'use client';
// Home: one learning path like Qalan - diagnostic, then the daily block, then streak and Kyōmei.
import { useEffect, useState } from 'react';
import { ArrowRight, Atom, Check, ClipboardCheck, Flame, GraduationCap, Snowflake, Sparkles, Target, Trophy } from 'lucide-react';
import { CURRENCY_NAME, DAY_OFFSET_MINUTES } from '@/lib/rules';
import { gradeLabel } from '@/components/auth-form';
import { L, type Lang } from '@/lib/catalog-base';
import { tr } from '@/lib/i18n';
import { pluralRu } from '@/lib/format';
import { TheoryShortcut } from '@/components/theory-library';
import type { Profile } from '@/lib/profile';
import type { ShopState } from '@/lib/shop';
import type { Streak } from '@/lib/kyomei';

type View = 'home' | 'learn' | 'progress' | 'physics' | 'diagnostic' | 'profile' | 'shop' | 'admin';
type Account = { nis: Streak; shop: ShopState; profile: Profile };
type Program = { sections: { code: string; percent: number | null; activeRun: string | null }[]; activeBlock: string | null; canStartBlock: boolean };

const text = {
  overview: L('YOUR LEARNING SPACE', 'ТВОЙ УЧЕБНЫЙ КАБИНЕТ', 'СЕНІҢ ОҚУ КАБИНЕТІҢ'),
  hello: L('A little curiosity. A big discovery.', 'Большие открытия начинаются с малого.', 'Үлкен жаңалық кішкентай қадамнан басталады.'),
  pathLabel: L('YOUR PATH', 'ТВОЙ ПУТЬ', 'СЕНІҢ ЖОЛЫҢ'),
  pathTitle: L('Diagnostic, then one block a day', 'Диагностика, потом один блок в день', 'Диагностика, содан кейін күніне бір блок'),
  pathBody: L('The diagnostic finds the task types you get wrong. The daily block trains exactly them until they stop being weak.', 'Диагностика находит виды задач, где ты ошибаешься. Ежедневный блок тренирует именно их, пока ошибки не уйдут.', 'Диагностика қате жіберетін есеп түрлерін табады. Күнделікті блок дәл соларды қате кеткенше жаттықтырады.'),
  step1: L('Diagnostic', 'Диагностика', 'Диагностика'),
  step1Body: L('One task per type in each section', 'По одной задаче на каждый вид в разделе', 'Әр бөлімде әр түрге бір есеп'),
  step2: L('Daily block', 'Ежедневный блок', 'Күнделікті блок'),
  step2Body: L('12-20 tasks on your weak types', '12-20 задач по слабым видам', 'Әлсіз түрлер бойынша 12-20 есеп'),
  step3: L('Streak and', 'Стрик и', 'Стрик және'),
  step3Body: L(`100 ${CURRENCY_NAME} for the first block of the day`, `100 ${CURRENCY_NAME} за первый блок дня`, `Күннің алғашқы блогы үшін 100 ${CURRENCY_NAME}`),
  sections: L('sections passed', 'разделов пройдено', 'бөлім өтілді'),
  start: L('Start', 'Начать', 'Бастау'),
  takeDiag: L('Take the diagnostic', 'Пройти диагностику', 'Диагностикадан өту'),
  openBlock: L('Go to today’s block', 'К сегодняшнему блоку', 'Бүгінгі блокқа'),
  continue: L('Continue', 'Продолжить', 'Жалғастыру'),
  locked: L('After the diagnostic', 'После диагностики', 'Диагностикадан кейін'),
  doneToday: L('Done today', 'Сегодня сделан', 'Бүгін орындалды'),
  frozenToday: L('Today is frozen', 'Сегодня заморожен', 'Бүгін мұздатылған'),
  notToday: L('Not yet today', 'Сегодня ещё нет', 'Бүгін әлі жоқ'),
  days: L('days in a row', 'дней подряд', 'күн қатарынан'),
  correct: L('Correct answers', 'Верных ответов', 'Дұрыс жауаптар'),
  accuracy: L('Accuracy', 'Точность', 'Дәлдік'),
  streak: L('Streak', 'Стрик', 'Стрик'),
  week: L('This week', 'Эта неделя', 'Осы апта'),
  weekNote: L('Blue - a finished block, snowflake - a frozen day', 'Синий - законченный блок, снежинка - заморозка', 'Көк - аяқталған блок, қар - мұздатылған күн'),
  goal: L('Your learning goal', 'Твоя учебная цель', 'Оқу мақсатың'),
  goalBody: L('A clear goal gives your learning direction.', 'Чёткая цель задаёт направление учёбе.', 'Нақты мақсат оқуыңа бағыт береді.'),
  setGoal: L('Set a goal', 'Поставить цель', 'Мақсат қою'),
  guide: L('Like a tutor, every day', 'Как репетитор, каждый день', 'Күн сайын репетитор сияқты'),
  guideBody: L('Hearts, a similar task after each mistake, video and a step-by-step solution - the same rules in the diagnostic and in blocks.', 'Сердца, похожая задача после каждой ошибки, видео и пошаговое решение - одни правила и в диагностике, и в блоках.', 'Жүректер, әр қатеден кейін ұқсас есеп, бейне және қадамдық шешім - диагностикада да, блоктарда да бірдей ереже.'),
};
type Key = keyof typeof text;
const localDay = (ms: number) => new Date(ms + DAY_OFFSET_MINUTES * 60000).toISOString().slice(0, 10);

export default function Dashboard({ account, lang, navigate }: { account: Account; lang: Lang; navigate: (v: View) => void }) {
  const t = (key: Key) => text[key][lang];
  const daysWord = (n: number) => lang === 'ru' ? pluralRu(n, 'день подряд', 'дня подряд', 'дней подряд') : lang === 'en' && n === 1 ? 'day in a row' : t('days');
  const [program, setProgram] = useState<Program | null>(null);
  useEffect(() => { fetch('/api/program', { cache: 'no-store', credentials: 'same-origin' }).then(r => r.ok ? r.json() as Promise<Program> : null).then(setProgram).catch(() => setProgram(null)); }, []);
  const nis = account.nis;
  const passed = program?.sections.filter(s => s.percent !== null).length ?? 0, total = program?.sections.length ?? 0;
  const diagDone = nis.diagnosed;
  const blockState = nis.todayDone ? t('doneToday') : nis.todayFrozen ? t('frozenToday') : t('notToday');
  const locale = lang === 'kk' ? 'kk-KZ' : lang === 'ru' ? 'ru-RU' : 'en-GB';
  const done = new Set(nis.days), frozen = new Set(nis.freezes.map(f => f.day));
  const week = Array.from({ length: 7 }, (_, i) => { const ms = Date.now() - (6 - i) * 86400000; return { day: localDay(ms), date: new Date(ms) }; });
  const metrics = [
    { label: t('correct'), value: nis.correct, note: nis.answers ? `${nis.correct} / ${nis.answers}` : '—', icon: Check, color: 'blue' },
    { label: t('accuracy'), value: nis.answers ? `${Math.round(nis.correct / nis.answers * 100)}%` : '—', note: '', icon: Target, color: 'violet' },
    { label: t('streak'), value: nis.streak, note: daysWord(nis.streak), icon: Flame, color: 'orange' },
    { label: tr('shopBalance', lang), value: account.shop.balance, note: CURRENCY_NAME, icon: Trophy, color: 'green' },
  ];
  const primary = !diagDone ? () => navigate('diagnostic') : () => navigate('learn');
  return <div className="dashboard">
    <div className="dashboard-welcome"><div><span className="eyebrow">{t('overview')}</span><h1>{tr(account.nis.diagnosed || account.nis.answers ? 'greeting' : 'greetingNew', lang)}, {account.profile.name.split(' ')[0]}<span className="greeting-dot">.</span></h1><p>{t('hello')}</p></div><span className="level-pill"><GraduationCap size={17}/>{gradeLabel(account.profile.level, lang)}</span></div>
    <div className="dashboard-grid">
      <div className="dashboard-main">
        <section className="discovery-card path-card"><div className="discovery-copy"><span className="hero-kicker"><Sparkles size={15}/>{t('pathLabel')}</span><h2>{t('pathTitle')}</h2><p>{t('pathBody')}</p>
          <ol className="path-steps">
            <li className={diagDone ? 'done' : 'current'}><span className="path-icon"><ClipboardCheck size={20}/></span><div><strong>{t('step1')}</strong><small>{program ? `${passed} / ${total} ${t('sections')}` : t('step1Body')}</small></div>
              <button className={diagDone ? 'secondary' : 'primary'} onClick={() => navigate('diagnostic')}>{diagDone ? t('continue') : t('start')}<ArrowRight size={16}/></button></li>
            <li className={!diagDone ? 'locked' : nis.todayDone ? 'done' : 'current'}><span className="path-icon"><Sparkles size={20}/></span><div><strong>{t('step2')}</strong><small>{diagDone ? blockState : t('step2Body')}</small></div>
              {diagDone ? <button className={nis.todayDone ? 'secondary' : 'primary'} onClick={() => navigate('learn')}>{program?.activeBlock ? t('continue') : t('start')}<ArrowRight size={16}/></button> : <span className="path-lock">{t('locked')}</span>}</li>
            <li className={nis.streak > 0 ? 'done' : ''}><span className="path-icon"><Flame size={20}/></span><div><strong>{t('step3')} {CURRENCY_NAME}</strong><small>{nis.streak > 0 ? `${nis.streak} ${daysWord(nis.streak)} · ${account.shop.balance} ${CURRENCY_NAME}` : t('step3Body')}</small></div>
              <button className="secondary" onClick={() => navigate('progress')}>{tr('progress', lang)}<ArrowRight size={16}/></button></li>
          </ol>
          <div className="hero-actions"><button className="primary" onClick={primary}>{!diagDone ? t('takeDiag') : t('openBlock')}<ArrowRight size={16}/></button></div>
        </div><div className="discovery-art" aria-hidden="true"/></section>
        <div className="dashboard-metrics">{metrics.map(({ label, value, note, icon: Icon, color }) => <section className="metric-card" key={label}><span className={'metric-icon ' + color}><Icon size={19}/></span><span className="metric-label">{label}</span><strong>{value}</strong><small>{note}</small></section>)}</div>
      </div>
      <aside className="dashboard-rail">
        <section className="card rhythm-card"><div className="section-heading"><h2>{t('week')}</h2></div>
          <div className="week-strip">{week.map(d => <div key={d.day} className={'week-day ' + (done.has(d.day) ? 'done' : frozen.has(d.day) ? 'frozen' : '')}><span>{d.date.toLocaleDateString(locale, { weekday: 'short' })}</span><b>{frozen.has(d.day) && !done.has(d.day) ? <Snowflake size={14}/> : d.date.getDate()}</b></div>)}</div>
          <p className="field-note">{t('weekNote')}</p><button className="rail-link" onClick={() => navigate('progress')}>{tr('progress', lang)}</button></section>
        <TheoryShortcut lang={lang} onOpen={() => navigate('physics')}/>
        <section className="card goal-card"><span className="goal-icon"><Target size={24}/></span><h2>{t('goal')}</h2><p>{account.profile.goal || t('goalBody')}</p><button className="secondary" onClick={() => navigate('profile')}>{account.profile.goal ? tr('editProfile', lang) : t('setGoal')}</button></section>
        <section className="guide-note"><Atom size={25}/><h3>{t('guide')}</h3><p>{t('guideBody')}</p><span>QUANAQYL A+</span></section>
      </aside>
    </div>
  </div>;
}
