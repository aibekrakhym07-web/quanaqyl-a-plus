'use client';
// NIS program UI: per-section diagnostics, the task window with hearts and dots, daily blocks, history.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, ChevronLeft, ClipboardCheck, Heart, Lock, Play, Snowflake, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Lang, Localized } from '@/lib/catalog-base';
import { sectionByCode, sectionName } from '@/lib/program';
import { unitLabel } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { CURRENCY_NAME, DAY_OFFSET_MINUTES, FREEZE_AHEAD_DAYS, FREEZES_PER_MONTH, HEARTS_MAX, SOLUTION_COST, VIDEO_COST } from '@/lib/rules';
import type { Streak } from '@/lib/kyomei';
import { youtubeEmbedUrl } from '@/lib/physics-theory';
import { useFocus } from '@/components/focus-provider';
import { gradeLabel } from '@/components/auth-form';

type PublicTask = { id: string; section: string; kind: string; objective: string; topic: Localized; stem: Localized; unit: string; hasVideo: boolean };
type Run = {
  id: string; type: 'diagnostic' | 'block'; section: string; status: string; hearts: number; dots: ('pending' | 'right' | 'wrong')[]; pos: number;
  initialCount: number; totalCount: number; correct: number; answers: number; task: PublicTask | null;
  review: null | { task: PublicTask; free: boolean; video?: string | null; solution?: Localized; expected?: number; hasVideo: boolean };
  weakKinds: string[];
};
type Program = { sections: { code: string; tasks: number; kinds: number; percent: number | null; activeRun: string | null }[]; activeBlock: string | null; blockSizes: number[]; blockMin: number; canStartBlock: boolean };
type HistoryRow = { id: string; type: string; section: string; status: string; number: number | null; initial_count: number; total_count: number; answer_count: number; correct_count: number; percent: number | null; started_at: number; finished_at: number | null };

const W = {
  diagTitle: { ru: 'Диагностика по программе НИШ', kk: 'НЗМ бағдарламасы бойынша диагностика', en: 'NIS program diagnostics' },
  diagBody: { ru: 'По одной задаче на каждый вид задач раздела. Ошибка добавляет похожую задачу и забирает сердце.', kk: 'Бөлімнің әр есеп түріне бір есептен. Қате ұқсас есеп қосады және бір жүректі алады.', en: 'One task per task type of the section. A mistake adds a similar task and costs a heart.' },
  noContent: { ru: 'Задачи по программе для твоих классов скоро появятся.', kk: 'Сыныптарыңа арналған бағдарлама есептері жақында қосылады.', en: 'Program tasks for your grades are coming soon.' },
  notPassed: { ru: 'Не пройдена', kk: 'Өтілмеген', en: 'Not taken' },
  passed: { ru: 'Пройдено', kk: 'Өтілді', en: 'Done' },
  start: { ru: 'Начать', kk: 'Бастау', en: 'Start' },
  continue: { ru: 'Продолжить', kk: 'Жалғастыру', en: 'Continue' },
  retake: { ru: 'Пройти снова', kk: 'Қайта өту', en: 'Retake' },
  check: { ru: 'Проверить', kk: 'Тексеру', en: 'Check' },
  next: { ru: 'Дальше', kk: 'Әрі қарай', en: 'Next' },
  right: { ru: 'Верно!', kk: 'Дұрыс!', en: 'Correct!' },
  wrong: { ru: 'Неверно. Добавлена похожая задача.', kk: 'Қате. Ұқсас есеп қосылды.', en: 'Wrong. A similar task was added.' },
  wrongNoAdd: { ru: 'Неверно.', kk: 'Қате.', en: 'Wrong.' },
  freeHelp: { ru: 'Сердец не осталось: посмотри решение и видео, потом реши похожую задачу.', kk: 'Жүрек қалмады: шешімін және бейнені қарап, ұқсас есепті шығар.', en: 'No hearts left: study the solution and video, then solve a similar task.' },
  video: { ru: 'Видеообъяснение', kk: 'Бейнетүсіндірме', en: 'Video explanation' },
  solution: { ru: 'Показать решение', kk: 'Шешімін көрсету', en: 'Show solution' },
  videoPending: { ru: 'Видео готовится', kk: 'Бейне дайындалуда', en: 'Video is being prepared' },
  needHearts: { ru: 'нужно', kk: 'керек', en: 'needs' },
  answer: { ru: 'Твой ответ', kk: 'Жауабың', en: 'Your answer' },
  answerRule: { ru: 'Число в указанных единицах. Можно с запятой и в виде 2,3e5.', kk: 'Көрсетілген бірліктегі сан. Үтірмен және 2,3e5 түрінде жазуға болады.', en: 'A number in the given unit. Decimal comma and 2.3e5 are fine.' },
  exit: { ru: 'Назад', kk: 'Артқа', en: 'Back' },
  doneTitle: { ru: 'Готово!', kk: 'Дайын!', en: 'Done!' },
  doneDiag: { ru: 'Слабые виды задач сохранены для персонального обучения.', kk: 'Әлсіз есеп түрлері жеке оқуға сақталды.', en: 'Weak task types are saved for personal learning.' },
  doneBlock: { ru: 'Блок закончен.', kk: 'Блок аяқталды.', en: 'Block finished.' },
  reward: { ru: 'за первый блок сегодня', kk: 'бүгінгі алғашқы блок үшін', en: 'for today’s first block' },
  rewardTaken: { ru: `Награда за сегодня уже получена. Новые ${CURRENCY_NAME} - за первый блок завтра.`, kk: `Бүгінгі сыйлық алынды. Жаңа ${CURRENCY_NAME} - ертеңгі алғашқы блок үшін.`, en: `Today’s reward is already taken. Next ${CURRENCY_NAME} - for tomorrow’s first block.` },
  weak: { ru: 'Слабых видов задач', kk: 'Әлсіз есеп түрлері', en: 'Weak task types' },
  blockTitle: { ru: 'Ежедневный блок', kk: 'Күнделікті блок', en: 'Daily block' },
  blockBody: { ru: 'Задачи по видам, где были ошибки в диагностике. Выбери размер блока.', kk: 'Диагностикада қате болған түрлер бойынша есептер. Блок көлемін таңда.', en: 'Tasks of the types you got wrong in diagnostics. Choose the block size.' },
  blockLocked: { ru: 'Пройди хотя бы одну диагностику по программе, чтобы открыть блоки.', kk: 'Блоктарды ашу үшін бағдарлама бойынша кемінде бір диагностикадан өт.', en: 'Take at least one program diagnostic to unlock blocks.' },
  blockActive: { ru: 'У тебя есть незаконченный блок.', kk: 'Аяқталмаған блогың бар.', en: 'You have an unfinished block.' },
  tasks: { ru: 'задач', kk: 'есеп', en: 'tasks' },
  history: { ru: 'История блоков', kk: 'Блоктар тарихы', en: 'Block history' },
  colNo: { ru: '№', kk: '№', en: '#' }, colStart: { ru: 'Начат', kk: 'Басталды', en: 'Started' }, colEnd: { ru: 'Закончен', kk: 'Аяқталды', en: 'Finished' },
  colTasks: { ru: 'Задач (было → стало)', kk: 'Есептер (бастапқы → соңғы)', en: 'Tasks (start → end)' }, colPct: { ru: 'Верно (из всех ответов)', kk: 'Дұрыс (барлық жауаптан)', en: 'Correct (of all answers)' },
  ofAll: { ru: 'верно из всех ответов, включая добавленные задачи', kk: 'қосылған есептерді қоса, барлық жауаптың дұрысы', en: 'correct of all answers, added tasks included' },
  inProgress: { ru: 'идёт', kk: 'жүріп жатыр', en: 'in progress' },
  colReview: { ru: 'Разбор', kk: 'Талдау', en: 'Review' },
  reviewOpen: { ru: 'Открыть разбор', kk: 'Талдауды ашу', en: 'Open review' },
  reviewTitle: { ru: 'Разбор блока', kk: 'Блокты талдау', en: 'Block review' },
  reviewBack: { ru: 'К истории блоков', kk: 'Блоктар тарихына', en: 'Back to block history' },
  reviewDiag: { ru: 'Разбор диагностики', kk: 'Диагностиканы талдау', en: 'Diagnostic review' },
  reviewBackDiag: { ru: 'К диагностике', kk: 'Диагностикаға', en: 'Back to diagnostics' },
  yourAnswer: { ru: 'Твой ответ', kk: 'Сенің жауабың', en: 'Your answer' },
  rightAnswer: { ru: 'Правильный ответ', kk: 'Дұрыс жауап', en: 'Correct answer' },
  rightShort: { ru: 'верно', kk: 'дұрыс', en: 'correct' },
  wrongShort: { ru: 'неверно', kk: 'қате', en: 'wrong' },
  solutionTitle: { ru: 'Решение', kk: 'Шешімі', en: 'Solution' },
  videoLink: { ru: 'Видеообъяснение', kk: 'Бейнетүсіндірме', en: 'Video explanation' },
  error: { ru: 'Не получилось. Попробуй ещё раз.', kk: 'Болмады. Қайталап көр.', en: 'Something went wrong. Try again.' },
  notEnough: { ru: 'Не хватает сердец.', kk: 'Жүрек жетпейді.', en: 'Not enough hearts.' },
  freezeTitle: { ru: 'Заморозка дня', kk: 'Күнді мұздату', en: 'Freeze a day' },
  freezeBody: { ru: 'В замороженный день блок не обязателен, и стрик не сгорает. Можно заморозить сегодня или день в ближайшие две недели.', kk: 'Мұздатылған күні блок міндетті емес, стрик үзілмейді. Бүгінді немесе алдағы екі аптадағы күнді мұздатуға болады.', en: 'On a frozen day the block is optional and the streak survives. Freeze today or a day in the next two weeks.' },
  freezeLeft: { ru: 'Осталось в этом месяце', kk: 'Осы айда қалды', en: 'Left this month' },
  freezeDay: { ru: 'День', kk: 'Күн', en: 'Day' },
  freezeButton: { ru: 'Заморозить', kk: 'Мұздату', en: 'Freeze' },
  freezeDone: { ru: 'День заморожен', kk: 'Күн мұздатылды', en: 'Day frozen' },
  freezeList: { ru: 'Заморозки', kk: 'Мұздатулар', en: 'Freezes' },
  freezeNone: { ru: 'Заморозок пока нет.', kk: 'Әзірге мұздату жоқ.', en: 'No freezes yet.' },
  colAdded: { ru: 'Добавлена', kk: 'Қосылды', en: 'Added' }, colBy: { ru: 'Кто добавил', kk: 'Кім қосты', en: 'Added by' },
  bySelf: { ru: 'ты', kk: 'өзің', en: 'you' }, byMentor: { ru: 'ментор', kk: 'ментор', en: 'mentor' },
  streakNow: { ru: 'Стрик', kk: 'Стрик', en: 'Streak' },
};
type Key = keyof typeof W;
const useW = (lang: Lang) => (k: Key) => W[k][lang];

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch('/api/' + path, body === undefined ? { cache: 'no-store', credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({})) as { error?: string };
  if (!r.ok) throw new Error(data.error || 'error');
  return data as T;
}
const fmtDate = (n: number | null, lang: Lang) => n ? new Intl.DateTimeFormat({ en: 'en-GB', ru: 'ru-RU', kk: 'kk-KZ' }[lang], { dateStyle: 'short', timeStyle: 'short' }).format(n) : '—';

export function NisDiagnostics({ lang, grade, onOpen, reviewId, onReviewShown }: { lang: Lang; grade: string; onOpen: (runId: string) => void; reviewId?: string | null; onReviewShown?: () => void }) {
  const w = useW(lang), [program, setProgram] = useState<Program | null>(null), [busy, setBusy] = useState('');
  const [history, setHistory] = useState<HistoryRow[]>([]), [reviewing, setReviewing] = useState<HistoryRow | null>(null);
  useEffect(() => {
    call<Program>('program').then(setProgram).catch(() => setProgram(null));
    call<{ history: HistoryRow[] }>('runs/history').then(h => setHistory(h.history)).catch(() => { });
  }, []);
  // Opened from the result screen of a diagnostic: show its review once the history is loaded.
  useEffect(() => {
    if (!reviewId) return;
    const row = history.find(h => h.id === reviewId && h.status === 'done');
    if (row) { setReviewing(row); onReviewShown?.(); }
  }, [history, reviewId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function start(code: string) {
    setBusy(code);
    try { const { run } = await call<{ run: Run }>('runs', { action: 'startDiagnostic', section: code }); onOpen(run.id); }
    catch { toast.error(w('error')); setBusy(''); }
  }
  const grades = [...new Set(program?.sections.map(s => sectionByCode.get(s.code)!.grade) ?? [])].sort((a, b) => a - b);
  if (reviewing) return <BlockReview row={reviewing} lang={lang} onBack={() => setReviewing(null)}/>;
  // The latest finished diagnostic of each section (the history is newest first).
  const lastDone = new Map<string, HistoryRow>();
  for (const h of history) if (h.type === 'diagnostic' && h.status === 'done' && !lastDone.has(h.section)) lastDone.set(h.section, h);
  return <section className="card nis-card"><div className="nis-head"><ClipboardCheck/><div><h2>{w('diagTitle')}</h2><p>{w('diagBody')}</p></div></div>
    {!program ? <p className="muted">…</p> : !program.sections.length ? <p className="muted">{w('noContent')}</p> : grades.map(g => <div key={g} className="nis-grade"><h3>{gradeLabel(String(g), lang)}</h3>
      {program.sections.filter(s => sectionByCode.get(s.code)!.grade === g).map(s => { const meta = sectionByCode.get(s.code)!; return <div className="nis-row" key={s.code}>
        <span className="topic-number nis-code">{s.code}</span><div className="nis-row-copy"><strong>{sectionName(meta, lang)}</strong><small>{s.percent === null ? w('notPassed') : `${w('passed')} · ${s.percent}%`}</small>
          {lastDone.has(s.code) && <button type="button" className="text-button nis-review-link" onClick={() => { setReviewing(lastDone.get(s.code)!); window.scrollTo({ top: 0 }); }}>{w('colReview')}<ArrowRight size={15}/></button>}</div>
        <button className={s.percent === null || s.activeRun ? 'primary' : 'secondary'} disabled={Boolean(busy)} onClick={() => s.activeRun ? onOpen(s.activeRun) : void start(s.code)}>{s.activeRun ? w('continue') : s.percent === null ? w('start') : w('retake')}<ArrowRight size={16}/></button>
      </div>; })}</div>)}
    {program && Number(grade) > 7 && <p className="field-note">{lang === 'ru' ? 'Диагностики идут от 7 класса до твоего; разделы без задач пока скрыты.' : lang === 'kk' ? 'Диагностикалар 7-сыныптан өз сыныбыңа дейін; есебі жоқ бөлімдер әзірге жасырын.' : 'Diagnostics go from grade 7 up to yours; sections without tasks are hidden for now.'}</p>}
  </section>;
}

export function NisBlocks({ lang, onOpen, reviewId, onReviewShown }: { lang: Lang; onOpen: (runId: string) => void; reviewId?: string | null; onReviewShown?: () => void }) {
  const w = useW(lang), [program, setProgram] = useState<Program | null>(null), [history, setHistory] = useState<HistoryRow[]>([]);
  const [size, setSize] = useState(12), [busy, setBusy] = useState(false), [reviewing, setReviewing] = useState<HistoryRow | null>(null);
  useEffect(() => {
    call<Program>('program').then(p => { setProgram(p); setSize(p.blockSizes[0]); }).catch(() => { });
    call<{ history: HistoryRow[] }>('runs/history').then(h => setHistory(h.history)).catch(() => { });
  }, []);
  async function start(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try { const { run } = await call<{ run: Run }>('runs', { action: 'startBlock', size }); onOpen(run.id); }
    catch (err) { toast.error((err as Error).message === 'need_diagnostic' ? w('blockLocked') : w('error')); setBusy(false); }
  }
  // Opened from the result screen of a block: show that block's review once the history is loaded.
  useEffect(() => {
    if (!reviewId) return;
    const row = history.find(h => h.id === reviewId && h.status === 'done');
    if (row) { setReviewing(row); onReviewShown?.(); }
  }, [history, reviewId]); // eslint-disable-line react-hooks/exhaustive-deps
  const blocks = history.filter(h => h.type === 'block');
  if (reviewing) return <BlockReview row={reviewing} lang={lang} onBack={() => setReviewing(null)}/>;
  const open = (b: HistoryRow) => { setReviewing(b); window.scrollTo({ top: 0 }); };
  return <><section className="card nis-card nis-block"><div className="nis-head"><Sparkles/><div><h2>{w('blockTitle')}</h2><p>{w('blockBody')}</p></div></div>
    {!program ? <p className="muted">…</p> : program.activeBlock ? <div className="nis-block-row"><p>{w('blockActive')}</p><button className="primary" onClick={() => onOpen(program.activeBlock!)}>{w('continue')}<ArrowRight size={16}/></button></div>
      : !program.canStartBlock ? <p className="nis-locked"><Lock size={16}/>{w('blockLocked')}</p>
      : <form className="nis-block-row" onSubmit={start}><div className="nis-sizes" role="radiogroup" aria-label={w('blockTitle')}>{program.blockSizes.map(n => <button type="button" role="radio" aria-checked={size === n} key={n} className={size === n ? 'selected' : ''} onClick={() => setSize(n)}>{n} {w('tasks')}</button>)}</div>
        <button className="primary" disabled={busy}><Play size={16}/>{w('start')}</button></form>}
  </section>
  {blocks.length > 0 && <section className="card nis-history"><h2>{w('history')}</h2><div className="nis-table"><table><thead><tr><th>{w('colNo')}</th><th>{w('colStart')}</th><th>{w('colEnd')}</th><th>{w('colTasks')}</th><th>{w('colPct')}</th><th>{w('colReview')}</th></tr></thead><tbody>
    {blocks.map(b => { const done = b.status === 'done'; return <tr key={b.id} className={done ? 'nis-row-link' : undefined} onClick={done ? () => open(b) : undefined}><td data-label={w('colNo')}>{b.number}</td><td data-label={w('colStart')}>{fmtDate(b.started_at, lang)}</td><td data-label={w('colEnd')}>{done ? fmtDate(b.finished_at, lang) : w('inProgress')}</td><td data-label={w('colTasks')}>{b.initial_count} → {b.total_count}</td><td data-label={w('colPct')}>{b.percent === null ? '—' : `${b.percent}% (${b.correct_count}/${b.answer_count})`}</td>
      <td data-label={w('colReview')}>{done ? <button type="button" className="text-button" aria-label={`${w('reviewOpen')} №${b.number}`} onClick={e => { e.stopPropagation(); open(b); }}>{w('colReview')}<ArrowRight size={15}/></button> : '—'}</td></tr>; })}
  </tbody></table></div></section>}</>;
}

type ReviewItem = { seq: number; task: PublicTask; value: string; correct: boolean; expected: number; solution: Localized; video: string | null };
type Review = { id: string; section: string; startedAt: number; finishedAt: number | null; correct: number; answers: number; items: ReviewItem[] };
const numText = (n: number, lang: Lang) => lang === 'en' ? String(n) : String(n).replace('.', ',');

/** Review of a finished block or diagnostic: every answer in order, the right answer and the solution (open for mistakes). */
function BlockReview({ row, lang, onBack }: { row: HistoryRow; lang: Lang; onBack: () => void }) {
  const w = useW(lang), [data, setData] = useState<Review | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { call<{ review: Review }>('runs/review?id=' + encodeURIComponent(row.id)).then(r => setData(r.review)).catch(() => setFailed(true)); }, [row.id]);
  const sections = row.section.split(',').map(code => { const s = sectionByCode.get(code); return s ? `${code} ${sectionName(s, lang)}` : code; }).join(' · ');
  return <section className="card nis-review-page">
    <button type="button" className="text-button" onClick={onBack}><ChevronLeft size={18}/>{w(row.type === 'diagnostic' ? 'reviewBackDiag' : 'reviewBack')}</button>
    <h2>{row.type === 'diagnostic' ? `${w('reviewDiag')} ${row.section}` : `${w('reviewTitle')} №${row.number}`}</h2>
    <p className="muted">{sections}<br/>{fmtDate(row.finished_at, lang)} · {row.percent ?? 0}% ({row.correct_count}/{row.answer_count}) - {w('ofAll')}</p>
    {failed ? <p className="error-text">{w('error')}</p> : !data ? <p className="muted" role="status">…</p> :
      <ol className="nis-review-items">{data.items.map((it, i) => { const unit = unitLabel(it.task.unit, lang); return <li key={it.seq} className={'nis-review-item ' + (it.correct ? 'is-right' : 'is-wrong')}>
        <div className="nis-review-top"><span className="nis-review-no">{i + 1}</span><span className="nis-review-topic">{it.task.topic[lang]}</span>
          <span className={'nis-review-verdict ' + (it.correct ? 'correct-text' : 'error-text')}>{it.correct ? <Check size={16}/> : <X size={16}/>}{it.correct ? w('rightShort') : w('wrongShort')}</span></div>
        <p className="problem-stem">{it.task.stem[lang]}</p>
        <div className="nis-review-answers"><div><span>{w('yourAnswer')}</span><strong className={it.correct ? 'correct-text' : 'error-text'}>{it.value} {unit}</strong></div>
          <div><span>{w('rightAnswer')}</span><strong>{numText(it.expected, lang)} {unit}</strong></div></div>
        {it.solution[lang] && <details className="nis-review-solution" open={!it.correct}><summary>{w('solutionTitle')}</summary><p className="pre-wrap">{it.solution[lang]}</p></details>}
        {it.video && <a className="text-button" href={it.video} target="_blank" rel="noreferrer"><Play size={15}/>{w('videoLink')}</a>}
      </li>; })}</ol>}
  </section>;
}

function Hearts({ n }: { n: number }) {
  return <span className="nis-hearts" aria-label={`${n} / ${HEARTS_MAX}`}>{Array.from({ length: HEARTS_MAX }, (_, i) => <Heart key={i} size={22} className={i < n ? 'full' : 'empty'} fill={i < n ? 'currentColor' : 'none'}/>)}</span>;
}

export function RunPlayer({ runId, lang, onExit, onReview }: { runId: string; lang: Lang; onExit: () => void; onReview?: (runId: string, type: Run['type']) => void }) {
  const w = useW(lang), focus = useFocus();
  const [run, setRun] = useState<Run | null>(null), [value, setValue] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [verdict, setVerdict] = useState<'right' | 'wrong' | null>(null), [showReview, setShowReview] = useState(false), [reward, setReward] = useState<number | null>(null);
  const load = useCallback(async () => { const { run } = await call<{ run: Run }>('runs?id=' + encodeURIComponent(runId)); setRun(run); if (run?.review) setShowReview(true); }, [runId]);
  useEffect(() => { void load().catch(() => setError('error')); focus.startForTasks(); return () => focus.stopForTasks(); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps
  // The last answer ends the session: pause the timer right away, not only when the player closes.
  useEffect(() => { if (run?.status === 'done') focus.stopForTasks(); }, [run?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // At 0 hearts the solution and the video open for free, without a click.
  useEffect(() => {
    if (!run?.review?.free || !showReview) return;
    if (run.review.solution === undefined) void reveal('solution');
    else if (run.review.video === undefined && run.review.hasVideo) void reveal('video');
  }, [run, showReview]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!run || busy) return;
    setBusy(true); setError('');
    try {
      const r = await call<{ correct: boolean; reward: number; run: Run }>('runs', { action: 'answer', runId: run.id, value });
      if (r.run.status === 'done') setReward(r.reward);
      setRun(r.run); setValue(''); setVerdict(r.correct ? 'right' : 'wrong'); setShowReview(!r.correct);
      if (r.correct) toast.success(w('right'));
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  async function reveal(what: 'video' | 'solution') {
    if (!run) return;
    try { const r = await call<{ run: Run }>('runs', { action: 'reveal', runId: run.id, what }); setRun(r.run); }
    catch (err) { toast.error((err as Error).message === 'not_enough_hearts' ? w('notEnough') : w('error')); }
  }
  if (!run) return <section className="card loading" role="status"><p>{error ? w('error') : '…'}</p>{error && <button className="primary" onClick={onExit}>{w('exit')}</button>}</section>;

  const meta = sectionByCode.get(run.section.split(',')[0]);
  const title = run.type === 'diagnostic' ? `${w('diagTitle')} · ${run.section}` : `${w('blockTitle')} · ${run.section.split(',').join(', ')}`;
  const done = run.status === 'done' && !showReview;
  const review = showReview ? run.review : null;
  const embed = review?.video ? youtubeEmbedUrl(review.video) : null;
  return <div className="quiz-wrap nis-player">
    <div className="nis-player-top"><button className="text-button" onClick={onExit}><ChevronLeft size={18}/>{w('exit')}</button><span className="nis-player-title">{title}{meta && run.type === 'diagnostic' ? ` · ${sectionName(meta, lang)}` : ''}</span><Hearts n={run.hearts}/></div>
    {done ? <section className="card result-card"><span className="eyebrow">{w('doneTitle')}</span><div className="big-score">{run.answers ? Math.round(100 * run.correct / run.answers) : 0}<span>%</span></div><p className="muted">{run.correct} / {run.answers} - {w('ofAll')}</p>
      <p>{run.type === 'diagnostic' ? w('doneDiag') : w('doneBlock')}</p>{run.type === 'diagnostic' && <p className="muted">{w('weak')}: {run.weakKinds.length}</p>}
      {run.type === 'block' && reward !== null && (reward > 0 ? <p className="nis-reward"><strong>+{reward} {CURRENCY_NAME}</strong> {w('reward')}</p> : <p className="muted">{w('rewardTaken')}</p>)}
      <div className="nis-result-actions">{onReview && <button className="secondary" onClick={() => onReview(run.id, run.type)}>{w(run.type === 'block' ? 'reviewTitle' : 'reviewDiag')}</button>}<button className="primary" onClick={onExit}><Check size={18}/>{w('next')}</button></div></section>
    : review ? <section className="card question-card nis-review">
      <p className={verdict === 'right' ? 'correct-text' : 'error-text'}><X size={18}/>{run.dots.length > run.initialCount && !review.free ? w('wrong') : review.free ? w('freeHelp') : w('wrongNoAdd')}</p>
      <div className="eyebrow">{review.task.topic[lang]}</div><p className="problem-stem">{review.task.stem[lang]}</p>
      <div className="nis-help">
        <button className="secondary" disabled={review.video !== undefined || !review.hasVideo || (!review.free && run.hearts < VIDEO_COST)} onClick={() => void reveal('video')}><Play size={16}/>{review.hasVideo ? w('video') : w('videoPending')}{!review.free && review.hasVideo && review.video === undefined && <span className="nis-cost"><Heart size={13} fill="currentColor"/>{VIDEO_COST}</span>}{!review.free && review.hasVideo && review.video === undefined && run.hearts < VIDEO_COST && <small> · {w('needHearts')} {VIDEO_COST}</small>}</button>
        <button className="secondary" disabled={review.solution !== undefined || (!review.free && run.hearts < SOLUTION_COST)} onClick={() => void reveal('solution')}>{w('solution')}{!review.free && review.solution === undefined && <span className="nis-cost"><Heart size={13} fill="currentColor"/>{SOLUTION_COST}</span>}{!review.free && review.solution === undefined && run.hearts < SOLUTION_COST && <small> · {w('needHearts')} {SOLUTION_COST}</small>}</button>
      </div>
      {embed && <div className="video-frame"><iframe src={embed + '?rel=0'} title={w('video')} allow="encrypted-media; picture-in-picture" allowFullScreen/></div>}
      {review.solution && <div className="solution-box"><h2>{w('solution')}</h2><p className="pre-wrap">{review.solution[lang]}</p>{review.expected !== undefined && <p><strong>{review.expected} {unitLabel(review.task.unit, lang)}</strong></p>}</div>}
      <div className="quiz-actions"><span/><button className="primary" onClick={() => { setShowReview(false); setVerdict(null); }}>{w('next')}<ArrowRight size={18}/></button></div>
    </section>
    : run.task && <form className="card question-card" onSubmit={submit}>
      <div className="eyebrow">{run.task.topic[lang]}{run.task.objective ? ` · ${run.task.objective}` : ''}</div>
      <p className="problem-stem">{run.task.stem[lang]}</p>
      <label className="field" htmlFor="nis-answer"><span>{w('answer')}</span><div className="answer-input"><input id="nis-answer" value={value} onChange={e => setValue(e.target.value)} autoComplete="off" inputMode="decimal" spellCheck={false} maxLength={80} autoFocus/><span>{unitLabel(run.task.unit, lang)}</span></div><small>{w('answerRule')}</small></label>
      <div className="quiz-actions"><p role="alert" className="error-text">{error ? tr(error, lang) : ''}</p><button className="primary" disabled={busy || !value.trim()}>{w('check')}<Check size={18}/></button></div>
    </form>}
    <div className="nis-dots" aria-label={`${run.pos} / ${run.dots.length}`}>{run.dots.map((d, i) => <span key={i} className={'nis-dot ' + d + (i === run.pos && !done ? ' current' : '')}/>)}</div>
    {!done && run.type === 'diagnostic' && <p className="field-note nis-note">{run.pos} / {run.dots.length}</p>}
  </div>;
}

// Local (Astana) day as YYYY-MM-DD, the same rule as the server (lib/kyomei.ts).
const localDay = (ms: number) => new Date(ms + DAY_OFFSET_MINUTES * 60000).toISOString().slice(0, 10);
const fmtDay = (day: string, lang: Lang) => new Intl.DateTimeFormat({ en: 'en-GB', ru: 'ru-RU', kk: 'kk-KZ' }[lang], { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(day + 'T00:00:00Z'));

/** Student freezes (prompt 2, item 8): up to FREEZES_PER_MONTH self-added days a month. */
export function NisFreezes({ lang, nis, onChange }: { lang: Lang; nis: Streak; onChange: () => Promise<void> | void }) {
  const w = useW(lang), today = localDay(Date.now()), last = localDay(Date.now() + FREEZE_AHEAD_DAYS * 86400000);
  const [day, setDay] = useState(today), [busy, setBusy] = useState(false);
  async function freeze() {
    setBusy(true);
    try { await call('freezes', { day }); toast.success(w('freezeDone')); await onChange(); }
    catch (err) { toast.error(tr((err as Error).message, lang)); }
    finally { setBusy(false); }
  }
  return <div className="two-columns">
    <section className="card"><Snowflake className="large-icon"/><h2>{w('freezeTitle')}</h2><p>{w('freezeBody')}</p>
      <p className="muted">{w('freezeLeft')}: <strong>{nis.freezesLeft} / {FREEZES_PER_MONTH}</strong> · {w('streakNow')}: <strong>{nis.streak}</strong></p>
      <div className="nis-freeze-form"><label className="field" htmlFor="freeze-day"><span>{w('freezeDay')}</span><input id="freeze-day" type="date" value={day} min={today} max={last} onChange={e => setDay(e.target.value)}/></label>
        <button className="primary" disabled={busy || !day || nis.freezesLeft <= 0} onClick={() => void freeze()}><Snowflake size={17}/>{w('freezeButton')}</button></div>
    </section>
    <section className="card"><h2>{w('freezeList')}</h2>{!nis.freezes.length ? <p className="muted">{w('freezeNone')}</p> :
      <div className="nis-table"><table><thead><tr><th>{w('freezeDay')}</th><th>{w('colAdded')}</th><th>{w('colBy')}</th></tr></thead>
        <tbody>{nis.freezes.map(f => <tr key={f.day}><td>{fmtDay(f.day, lang)}</td><td>{fmtDate(f.createdAt, lang)}</td><td>{f.addedBy === 'self' ? w('bySelf') : w('byMentor')}</td></tr>)}</tbody></table></div>}</section>
  </div>;
}
