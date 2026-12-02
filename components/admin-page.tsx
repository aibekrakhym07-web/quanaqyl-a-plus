'use client';
// Mentor page (prompt 2, item 9): students with progress and streak, freezes, task import.
import { useCallback, useEffect, useState } from 'react';
import { Snowflake, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { Lang } from '@/lib/catalog-base';
import { tr } from '@/lib/i18n';
import { DAY_OFFSET_MINUTES } from '@/lib/rules';
import { gradeLabel } from '@/components/auth-form';

type Student = { id: string; name: string; email: string; role: string; grade: string | null; createdAt: number; answers: number; correct: number; lastAt: number | null; blocks: number; todayDone: boolean; streak: number };
type FreezeRow = { userId: string; name: string; day: string; addedBy: string; createdAt: number };
type Data = { students: Student[]; freezes: FreezeRow[]; tasks: { section: string; n: number }[] };

const T = {
  title: { ru: 'Ментор', kk: 'Ментор', en: 'Mentor' },
  sub: { ru: 'Ученики, их прогресс и стрик, заморозки и загрузка задач.', kk: 'Оқушылар, олардың прогресі мен стригі, мұздатулар және есептерді жүктеу.', en: 'Students, their progress and streak, freezes and task import.' },
  students: { ru: 'Ученики', kk: 'Оқушылар', en: 'Students' },
  name: { ru: 'Имя', kk: 'Аты', en: 'Name' }, grade: { ru: 'Класс', kk: 'Сынып', en: 'Grade' },
  answers: { ru: 'Ответов (верно)', kk: 'Жауаптар (дұрыс)', en: 'Answers (correct)' }, blocks: { ru: 'Блоков', kk: 'Блоктар', en: 'Blocks' },
  streak: { ru: 'Стрик', kk: 'Стрик', en: 'Streak' }, today: { ru: 'Сегодня', kk: 'Бүгін', en: 'Today' }, last: { ru: 'Последний ответ', kk: 'Соңғы жауап', en: 'Last answer' },
  yes: { ru: 'блок есть', kk: 'блок бар', en: 'done' }, no: { ru: 'нет', kk: 'жоқ', en: 'no' },
  freezeFor: { ru: 'Заморозка', kk: 'Мұздату', en: 'Freeze' }, add: { ru: 'Добавить', kk: 'Қосу', en: 'Add' }, added: { ru: 'Заморозка добавлена', kk: 'Мұздату қосылды', en: 'Freeze added' },
  freezes: { ru: 'Таблица заморозок', kk: 'Мұздатулар кестесі', en: 'Freezes' }, day: { ru: 'День', kk: 'Күн', en: 'Day' },
  when: { ru: 'Дата добавления', kk: 'Қосылған күні', en: 'Added' }, by: { ru: 'Кто добавил', kk: 'Кім қосты', en: 'Added by' }, self: { ru: 'ученик', kk: 'оқушы', en: 'student' },
  none: { ru: 'Пока пусто.', kk: 'Әзірге бос.', en: 'Nothing yet.' },
  import: { ru: 'Импорт задач (CSV)', kk: 'Есептерді импорттау (CSV)', en: 'Task import (CSV)' },
  importBody: { ru: 'Колонки: grade, section, topic_ru, topic_kk, objective, kind, stem_ru, stem_kk, answer, tolerance, unit, solution_ru, solution_kk, video_url, source. Если хоть одна строка с ошибкой, ничего не записывается. Повторная загрузка той же задачи обновляет её.', kk: 'Бағандар: grade, section, topic_ru, topic_kk, objective, kind, stem_ru, stem_kk, answer, tolerance, unit, solution_ru, solution_kk, video_url, source. Бір жолда қате болса, ештеңе жазылмайды. Сол есепті қайта жүктеу оны жаңартады.', en: 'Columns: grade, section, topic_ru, topic_kk, objective, kind, stem_ru, stem_kk, answer, tolerance, unit, solution_ru, solution_kk, video_url, source. One bad row stops the whole import. Re-importing a task updates it.' },
  choose: { ru: 'Выбрать CSV', kk: 'CSV таңдау', en: 'Choose CSV' }, imported: { ru: 'Загружено задач', kk: 'Жүктелген есептер', en: 'Tasks imported' },
  inDb: { ru: 'Задач в базе по разделам', kk: 'Бөлімдер бойынша есептер', en: 'Tasks by section' },
  admin: { ru: 'ментор', kk: 'ментор', en: 'mentor' },
};
type K = keyof typeof T;
const locale = { en: 'en-GB', ru: 'ru-RU', kk: 'kk-KZ' } as const;
const localDay = (ms: number) => new Date(ms + DAY_OFFSET_MINUTES * 60000).toISOString().slice(0, 10);

export default function AdminPage({ lang }: { lang: Lang }) {
  const t = (k: K) => T[k][lang];
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('');
  const [days, setDays] = useState<Record<string, string>>({}), [busy, setBusy] = useState('');
  const [importResult, setImportResult] = useState<{ imported: number; errors: string[] } | null>(null);
  const load = useCallback(async () => {
    const r = await fetch('/api/admin', { cache: 'no-store', credentials: 'same-origin' });
    const d: any = await r.json().catch(() => ({}));
    if (!r.ok) { setError(d.error || 'error'); return; }
    setData(d as Data);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const fmt = (n: number | null) => n ? new Intl.DateTimeFormat(locale[lang], { dateStyle: 'short', timeStyle: 'short' }).format(n) : '—';
  const fmtDay = (day: string) => new Intl.DateTimeFormat(locale[lang], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(day + 'T00:00:00Z'));

  async function freeze(userId: string) {
    const day = days[userId] || localDay(Date.now());
    setBusy(userId);
    try {
      const r = await fetch('/api/admin', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'freeze', userId, day }) });
      const d: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'error');
      toast.success(t('added')); await load();
    } catch (err) { toast.error(tr((err as Error).message, lang)); }
    finally { setBusy(''); }
  }
  async function importFile(file: File | null) {
    if (!file) return;
    setBusy('import'); setImportResult(null);
    try {
      const r = await fetch('/api/admin', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'text/csv' }, body: await file.text() });
      const d: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'error');
      setImportResult(d); if (d.imported) await load();
    } catch (err) { toast.error(tr((err as Error).message, lang)); }
    finally { setBusy(''); }
  }

  if (error) return <section className="card"><p className="error-text">{tr(error, lang)}</p></section>;
  if (!data) return <section className="card loading" role="status"><p>…</p></section>;
  const students = data.students.filter(s => s.role !== 'admin');
  return <div className="admin-page">
    <div className="page-heading"><div><h1>{t('title')}</h1><p>{t('sub')}</p></div></div>
    <section className="card"><h2><Users/>{t('students')} · {students.length}</h2>
      <div className="nis-table"><table><thead><tr><th>{t('name')}</th><th>{t('grade')}</th><th>{t('answers')}</th><th>{t('blocks')}</th><th>{t('streak')}</th><th>{t('today')}</th><th>{t('last')}</th><th>{t('freezeFor')}</th></tr></thead>
        <tbody>{students.map(s => <tr key={s.id}>
          <td><strong>{s.name}</strong><br/><small>{s.email}</small></td>
          <td>{s.grade ? gradeLabel(String(s.grade), lang) : '—'}</td>
          <td>{s.answers} ({s.answers ? Math.round(100 * s.correct / s.answers) : 0}%)</td>
          <td>{s.blocks}</td><td>{s.streak}</td><td>{s.todayDone ? t('yes') : t('no')}</td><td>{fmt(s.lastAt)}</td>
          <td><div className="admin-freeze"><input type="date" aria-label={t('day')} value={days[s.id] || localDay(Date.now())} onChange={e => setDays(d => ({ ...d, [s.id]: e.target.value }))}/>
            <button className="secondary" disabled={busy === s.id} onClick={() => void freeze(s.id)}><Snowflake size={15}/>{t('add')}</button></div></td>
        </tr>)}</tbody></table></div>
    </section>
    <section className="card"><h2><Snowflake/>{t('freezes')}</h2>{!data.freezes.length ? <p className="muted">{t('none')}</p> :
      <div className="nis-table"><table><thead><tr><th>{t('when')}</th><th>{t('day')}</th><th>{t('name')}</th><th>{t('by')}</th></tr></thead>
        <tbody>{data.freezes.map(f => <tr key={f.userId + f.day}><td>{fmt(f.createdAt)}</td><td>{fmtDay(f.day)}</td><td>{f.name}</td><td>{f.addedBy === 'self' ? t('self') : `${t('admin')} (${f.addedBy})`}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="card"><h2><Upload/>{t('import')}</h2><p className="muted">{t('importBody')}</p>
      <label className="secondary admin-upload"><Upload size={16}/>{t('choose')}<input type="file" accept=".csv,text/csv" className="visually-hidden" disabled={busy === 'import'} onChange={e => { void importFile(e.target.files?.[0] || null); e.target.value = ''; }}/></label>
      {importResult && (importResult.errors.length ? <ul className="error-text admin-errors">{importResult.errors.slice(0, 30).map(e => <li key={e}>{e}</li>)}</ul> : <p className="correct-text">{t('imported')}: {importResult.imported}</p>)}
      <p className="muted">{t('inDb')}: {data.tasks.map(x => `${x.section} - ${x.n}`).join(', ') || '—'}</p>
    </section>
  </div>;
}
