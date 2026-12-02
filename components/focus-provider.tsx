'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Timer as TimerIcon } from 'lucide-react';
import { tr } from '@/lib/i18n';
import type { Lang } from '@/lib/catalog-base';
import type { FocusAction, FocusCommand, FocusSnapshot } from '@/lib/focus';
import { focusRequestId, focusRemaining } from '@/lib/focus';

type FocusContextValue = {
  snapshot: FocusSnapshot | null; clockOffset: number; busy: boolean; error: string;
  expanded: boolean; setExpanded: (value: boolean) => void;
  open: boolean; setOpen: (value: boolean) => void;
  autoStart: boolean; setAutoStart: (value: boolean) => void;
  startForTasks: () => void;
  stopForTasks: () => void;
  send: (action: FocusAction, settings?: { workMinutes: number; breakMinutes: number }) => Promise<void>;
  retry: () => void;
};
export const FocusContext = createContext<FocusContextValue | null>(null);
export function useFocus() {
  const value = useContext(FocusContext);
  if (!value) throw new Error('FocusProvider is missing');
  return value;
}
export default function FocusProvider({ children, lang }: { children: ReactNode; lang: Lang }) {
  const [snapshot, setSnapshot] = useState<FocusSnapshot | null>(null);
  const [clockOffset, setOffset] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
  // Hidden by default; open/expanded state and the auto-start switch survive reloads.
  const [expanded, setExpandedState] = useState(true), [open, setOpenState] = useState(false), [autoStart, setAutoStartState] = useState(true);
  const remember = (key: string, value: boolean) => { try { localStorage.setItem(key, value ? '1' : '0'); } catch { } };
  const setExpanded = useCallback((value: boolean) => { setExpandedState(value); remember('quanaqyl-focus-expanded', value); }, []);
  const setOpen = useCallback((value: boolean) => { setOpenState(value); remember('quanaqyl-focus-open', value); }, []);
  const setAutoStart = useCallback((value: boolean) => { setAutoStartState(value); remember('quanaqyl-focus-autostart', value); }, []);
  useEffect(() => {
    try {
      const read = (key: string) => localStorage.getItem(key);
      if (read('quanaqyl-focus-open') === '1') setOpenState(true);
      if (read('quanaqyl-focus-expanded') === '0') setExpandedState(false);
      if (read('quanaqyl-focus-autostart') === '0') setAutoStartState(false);
    } catch { }
  }, []);
  const current = useRef<FocusSnapshot | null>(null), offset = useRef(0), language = useRef(lang);
  language.current = lang;
  const inFlight = useRef(false), pending = useRef<FocusCommand | null>(null), sequence = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null), alive = useRef(true);
  const apply = useCallback((next: FocusSnapshot, began: number) => {
    if (!alive.current || (current.current && next.timer.revision < current.current.timer.revision)) return;
    const previous = current.current?.timer;
    if (previous?.phase === 'work' && next.timer.phase !== 'work' && next.sessions.some(s => s.id === previous.sessionId && s.completed)) {
      toast.success(tr(next.timer.phase === 'break' ? 'focusWorkDone' : 'focusCycleDone', language.current));
    } else if (previous?.phase === 'break' && next.timer.phase === 'idle') toast.info(tr('focusBreakDone', language.current));
    offset.current = next.serverNow - (began + Date.now()) / 2;
    current.current = next; setSnapshot(next); setOffset(offset.current);
  }, []);
  const refresh = useCallback(async () => {
    if (inFlight.current || pending.current) return;
    const seq = ++sequence.current, began = Date.now();
    try {
      const response = await fetch('/api/focus', { credentials: 'same-origin', cache: 'no-store' });
      const body = await response.json() as FocusSnapshot & { error?: string };
      if (!response.ok) throw new Error(body.error || 'focusSaveError');
      if (seq === sequence.current && alive.current) { apply(body, began); setError(''); }
    } catch (e) { if (seq === sequence.current && alive.current) setError((e as Error).message === 'unauthorized' ? 'unauthorized' : 'focusSaveError'); }
  }, [apply]);
  const perform = useCallback(async (command: FocusCommand) => {
    if (inFlight.current) return;
    inFlight.current = true; pending.current = command; ++sequence.current;
    setBusy(true); setError('');
    let conflict = false;
    const began = Date.now();
    try {
      const response = await fetch('/api/focus', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) });
      const body = await response.json() as FocusSnapshot & { error?: string };
      if (!response.ok) {
        if (response.status < 500) pending.current = null;
        conflict = response.status === 409;
        throw new Error(body.error || 'focusSaveError');
      }
      pending.current = null; apply(body, began); channel.current?.postMessage('updated');
    } catch (e) {
      if (alive.current) setError(['focusInvalid', 'focusConflict', 'unauthorized'].includes((e as Error).message) ? (e as Error).message : 'focusSaveError');
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
    if (conflict) { toast.info(tr('focusConflict', language.current)); await refresh(); }
  }, [apply, refresh]);
  const send = useCallback(async (action: FocusAction, settings?: { workMinutes: number; breakMinutes: number }) => {
    if (!current.current || inFlight.current || pending.current) return;
    await perform({ action, revision: current.current.timer.revision, requestId: focusRequestId(), ...(action === 'start' ? settings : {}) });
  }, [perform]);
  useEffect(() => {
    alive.current = true;
    void refresh();
    const onVisible = () => { if (!document.hidden) void refresh(); };
    window.addEventListener('focus', onVisible); document.addEventListener('visibilitychange', onVisible);
    const poll = window.setInterval(() => { if (!document.hidden) void refresh(); }, 20_000);
    try { channel.current = new BroadcastChannel('quanaqyl-focus'); channel.current.onmessage = () => { void refresh(); }; } catch { /* Polling supports browsers without BroadcastChannel. */ }
    return () => { alive.current = false; ++sequence.current; clearInterval(poll); window.removeEventListener('focus', onVisible); document.removeEventListener('visibilitychange', onVisible); channel.current?.close(); channel.current = null; };
  }, [refresh]);
  useEffect(() => {
    const tick = window.setInterval(() => {
      const timer = current.current?.timer;
      if (!error && timer?.status === 'running' && timer.deadline !== null && Date.now() + offset.current >= timer.deadline) void send('sync');
    }, 750);
    return () => clearInterval(tick);
  }, [send, error]);
  // Called when a diagnostic or a task block starts: show the compact timer and start it if idle,
  // or resume it if it was paused when the last task session ended.
  // Which timer the tasks started is kept by its session id in localStorage, so pause and resume
  // keep working after a reload or on the next day; a timer started by hand gets another id.
  const AUTO_KEY = 'quanaqyl-focus-auto-session';
  const START_WAIT_MS = 15000;
  const starting = useRef(0); // when tasks asked to start the timer; its session id is not known yet
  const waitingForStart = () => starting.current > 0 && Date.now() - starting.current < START_WAIT_MS;
  useEffect(() => {
    const timer = snapshot?.timer;
    if (!starting.current) return;
    if (!waitingForStart()) { starting.current = 0; return; }
    if (timer?.sessionId && timer.status === 'running') { starting.current = 0; try { localStorage.setItem(AUTO_KEY, timer.sessionId); } catch { } }
  }, [snapshot]); // eslint-disable-line react-hooks/exhaustive-deps
  const startedByTasks = (timer: FocusSnapshot['timer'] | undefined) => {
    if (waitingForStart()) return true;
    try { return Boolean(timer?.sessionId) && localStorage.getItem(AUTO_KEY) === timer!.sessionId; } catch { return false; }
  };
  const startForTasks = useCallback(() => {
    if (!autoStart) return;
    setOpen(false);
    const timer = current.current?.timer;
    if (timer && timer.phase === 'idle') { starting.current = Date.now(); void send('start', { workMinutes: timer.workMinutes, breakMinutes: timer.breakMinutes }); }
    else if (timer && timer.status === 'paused' && startedByTasks(timer)) void send('resume');
  }, [autoStart, send, setOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // Called when the student leaves or finishes a task session: pause a timer that the tasks started,
  // so it does not keep counting focus time on other pages. A timer started by hand is left alone.
  const stopForTasks = useCallback(() => {
    const timer = current.current?.timer;
    if (startedByTasks(timer) && timer?.status === 'running' && timer.phase === 'work') void send('pause');
  }, [send]); // eslint-disable-line react-hooks/exhaustive-deps
  return <FocusContext.Provider value={{ snapshot, clockOffset, busy, error, expanded, setExpanded, open, setOpen, autoStart, setAutoStart, startForTasks, stopForTasks, send, retry: () => { if (pending.current) void perform(pending.current); else void refresh(); } }}>{children}</FocusContext.Provider>;
}

// Header button: opens or closes the full Pomodoro panel. While the timer runs and the panel
// is closed, the button itself is the compact view (time left), so nothing floats over the page.
export function FocusToggle({ label }: { label: string }) {
  const { open, setOpen, snapshot, clockOffset } = useFocus();
  const [now, setNow] = useState(Date.now());
  const timer = snapshot?.timer;
  const active = Boolean(timer && timer.phase !== 'idle');
  useEffect(() => { if (!active) return; const id = window.setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [active]);
  let time = '';
  if (timer && active) { const sec = Math.ceil(focusRemaining(timer, now + clockOffset) / 1000); time = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; }
  return <button type="button" className={'focus-toggle ' + (open ? 'is-open ' : '') + (active ? 'is-active ' : '') + (timer?.phase === 'break' ? 'is-rest' : '')} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={active ? `${label}: ${time}` : label} title={label}><TimerIcon size={19}/>{active && <span className="focus-toggle-time">{time}</span>}</button>;
}
