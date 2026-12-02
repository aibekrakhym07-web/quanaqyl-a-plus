'use client';
import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react';
import Image from 'next/image';
import { CURRENCY_NAME } from '@/lib/rules';
import { Flame, ShoppingBag, Home, BookOpen, BarChart3, Atom, ClipboardCheck, UserRound, Upload, Trash2, Save, MapPin, Target, ShieldCheck, LogOut, Phone, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { SidebarProvider, Sidebar, SidebarContent, SidebarFooter, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Slider } from '@/components/ui/slider';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { tr } from '@/lib/i18n';
import { pluralRu, unitLabel } from '@/lib/format';
import { shrinkPhoto, PHOTO_INPUT_MAX } from '@/lib/photo-shrink';
import Dashboard from '@/components/dashboard';
import AuthForm, { gradeLabel } from '@/components/auth-form';
import { NisDiagnostics, NisBlocks, NisFreezes, RunPlayer } from '@/components/nis-program';
import AdminPage from '@/components/admin-page';
import type { Streak } from '@/lib/kyomei';
import { GRADES } from '@/lib/rules';
import PhysicsHub from '@/components/physics-hub';
import KyomeiShop from '@/components/kyomei-shop';
import ShopCollection from '@/components/shop-collection';
import FocusProvider, { FocusToggle } from '@/components/focus-provider';
import FocusTimer from '@/components/focus-timer';
import FocusStats from '@/components/focus-stats';
import type { ShopState } from '@/lib/shop';
import type { Lang } from '@/lib/catalog-base';
import { validateProfile, profileLimits, type Profile } from '@/lib/profile';
type View = 'home' | 'learn' | 'progress' | 'physics' | 'diagnostic' | 'profile' | 'shop' | 'admin';
type Account = {
    nis: Streak;
    shop: ShopState;
    profile: Profile;
    photo: string | null;
    email: string;
};
const navigation: {
    key: View;
    Icon: typeof Home;
}[] = [{ key: 'home', Icon: Home }, { key: 'diagnostic', Icon: ClipboardCheck }, { key: 'learn', Icon: BookOpen }, { key: 'progress', Icon: BarChart3 }, { key: 'physics', Icon: Atom }, { key: 'shop', Icon: ShoppingBag }, { key: 'profile', Icon: UserRound }];
const locales = { en: 'en-GB', ru: 'ru-RU', kk: 'kk-KZ' };
const viewKeys = [...navigation.map(n => n.key), 'admin' as View];
async function api<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch('/api/' + path, { ...options, credentials: 'same-origin', cache: 'no-store' });
    const body = await response.json().catch(() => ({})) as {
        error?: string;
    };
    if (!response.ok)
        throw new Error(body.error || 'error');
    return body as T;
}
const send = (body: unknown, method = 'POST') => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
function useT(lang: Lang) { return (key: string) => tr(key, lang); }
function Avatar({ name, photo, large = false }: {
    name: string;
    photo: string | null;
    large?: boolean;
}) {
    const [failed, setFailed] = useState<string | null>(null);
    return <span className={'avatar ' + (large ? 'avatar-large' : '')}>{photo && failed !== photo ? <img src={photo} alt="" onError={() => setFailed(photo)}/> : <span>{name.trim().slice(0, 1).toUpperCase() || <UserRound />}</span>}</span>;
}
function Choice({ value, onChange, label, items, id }: {
    value: string;
    onChange: (v: string) => void;
    label: string;
    items: {
        value: string;
        label: string;
    }[];
    id?: string;
}) { return <Select value={value} onValueChange={onChange}><SelectTrigger id={id} aria-label={label} className="choice"><SelectValue /></SelectTrigger><SelectContent>{items.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent></Select>; }
function Language({ lang, onChange }: {
    lang: Lang;
    onChange: (l: Lang) => void;
}) { return <Choice label={tr('language', lang)} value={lang} onChange={v => onChange(v as Lang)} items={[{ value: 'ru', label: 'Русский' }, { value: 'kk', label: 'Қазақша' }, { value: 'en', label: 'English' }]}/>; }
function Level({ value, onChange, lang, id }: {
    value: string;
    onChange: (v: string) => void;
    lang: Lang;
    id?: string;
}) { const t = useT(lang); return <Choice id={id} label={t('level')} value={value} onChange={onChange} items={GRADES.map(v => ({ value: v, label: gradeLabel(v, lang) }))}/>; }
function Heading({ title, subtitle }: {
    title: string;
    subtitle?: string;
}) { return <div className="page-heading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div><div className="page-orbit" aria-hidden="true"/></div>; }
async function signOut() {
    try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    }
    finally {
        location.href = '/';
    }
}
const signOutClick = (e: React.MouseEvent) => { e.preventDefault(); void signOut(); };
function AppNavigation({ view, navigate, lang, admin }: {
    view: View;
    navigate: (v: View) => void;
    lang: Lang;
    admin: boolean;
}) { const t = useT(lang), { setOpenMobile } = useSidebar(); return <><SidebarContent><nav aria-label={t('menu')}><SidebarMenu>{[...navigation, ...(admin ? [{ key: 'admin' as View, Icon: ShieldCheck }] : [])].map(({ key, Icon }) => <SidebarMenuItem key={key}><SidebarMenuButton isActive={view === key} onClick={() => { navigate(key); setOpenMobile(false); }} className="nav-item" aria-current={view === key ? 'page' : undefined}><Icon /><span>{t(key)}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></nav></SidebarContent><SidebarFooter className="nav-footer"><div className="sidebar-quote"><span>Білім</span><span>жарық болашаққа</span><span>бастайды</span></div><a href="/" onClick={signOutClick}><LogOut size={18}/>{t('signout')}</a></SidebarFooter></>; }
export default function LearningApp({ user }: {
    user: {
        name: string;
        email: string;
        role: 'student' | 'admin';
    } | null;
}) {
    const [lang, setLang] = useState<Lang>('ru'), [view, setView] = useState<View>('home'), [account, setAccount] = useState<Account | null>(null), [loadError, setLoadError] = useState(''), [dirty, setDirty] = useState(false), [pendingNav, setPendingNav] = useState<View | null>(null);
    const t = useT(lang), loaded = useRef(false);
    const [physicsModuleId, setPhysicsModuleId] = useState<string | undefined>();
    const [physicsVisit, setPhysicsVisit] = useState(0);
    const [profileCollection, setProfileCollection] = useState(false);
    const [runId, setRunId] = useState<string | null>(null), [reviewId, setReviewId] = useState<string | null>(null);
    const changeLang = (l: Lang) => {
        setLang(l);
        try {
            localStorage.setItem('quanaqyl-language', l);
        }
        catch { }
    };
    const load = useCallback(async () => {
        setLoadError('');
        try {
            const a = await api<Account>('account');
            setAccount(a);
            if (!loaded.current) {
                let preferred: string | null = null;
                try {
                    preferred = localStorage.getItem('quanaqyl-language');
                }
                catch { }
                setLang(['en', 'ru', 'kk'].includes(preferred || '') ? preferred as Lang : a.profile.lang);
                loaded.current = true;
            }
        }
        catch (e) {
            setLoadError((e as Error).message);
        }
    }, []);
    useEffect(() => {
        try {
            const l = localStorage.getItem('quanaqyl-language');
            if (l && ['ru', 'kk', 'en'].includes(l))
                setLang(l as Lang);
        }
        catch { }
        const hash = location.hash.slice(1) === 'theory' ? 'physics' : location.hash.slice(1);
        if (viewKeys.includes(hash as View))
            setView(hash as View);
        if (user)
            void load();
    }, [user, load]);
    useEffect(() => { document.documentElement.lang = lang; }, [lang]);
    useEffect(() => {
        if (!dirty)
            return;
        const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', guard);
        return () => window.removeEventListener('beforeunload', guard);
    }, [dirty]);
    const navigate = (v: View) => {
        if (v === 'physics') { setPhysicsModuleId(undefined); setPhysicsVisit(n => n + 1); }
        if (dirty) {
            setPendingNav(v);
            return;
        }
        go(v);
    };
    const go = (v: View) => { setRunId(null); setProfileCollection(false); setDirty(false); setView(v); history.replaceState(null, '', '#' + v); window.scrollTo({ top: 0, behavior: 'instant' }); };
    if (!user)
        return <AuthForm lang={lang} languageControl={<Language lang={lang} onChange={changeLang}/>}/>;
    return <FocusProvider lang={lang}><SidebarProvider style={{ '--sidebar-width': '260px' } as React.CSSProperties}>
  <a className="skip-link" href="#main-content">{t('skip')}</a>
  <Sidebar className="site-sidebar"><AppNavigation view={view} navigate={navigate} lang={lang} admin={user?.role === 'admin'}/></Sidebar>
  <div className="workspace"><header className="app-header"><SidebarTrigger aria-label={t('menu')} className="mobile-menu"/><button className="brand" onClick={() => navigate('home')} aria-label="QuanAQYL A+"><Image src="/assets/logo.webp" alt="QuanAQYL A+" width={600} height={200} priority unoptimized/></button><p className="header-tagline">{lang === 'ru' ? 'Твой путь к пониманию физики' : lang === 'kk' ? 'Физиканы түсінуге бастайтын жолың' : 'Your path to understanding physics'}</p><div className="header-controls"><FocusToggle label={t('focusToggle')}/><Language lang={lang} onChange={changeLang}/><button className="user-button" onClick={() => navigate('profile')} aria-label={t('profile')}><Avatar name={account?.profile.name || user.name} photo={account?.photo || null}/><span>{account?.profile.name || user.name}</span></button></div></header>
  <main id="main-content" tabIndex={-1}>
   <nav className="portal-breadcrumb" aria-label={lang === 'ru' ? 'Путь по сайту' : lang === 'kk' ? 'Сайттағы жол' : 'Breadcrumb'}><button onClick={() => navigate('home')}>QuanAQYL A+</button><ChevronRight size={14}/><span>{t(view)}</span></nav>
   {!account ? <section className="card loading" role="status"><Atom className={!loadError ? 'spin' : ''}/><p>{loadError ? t('loadError') : t('loading')}</p>{loadError && <button className="primary" onClick={() => void load()}>{t('retry')}</button>}</section> :
            runId ? <RunPlayer key={runId} runId={runId} lang={lang} onExit={() => { setRunId(null); void load(); }} onReview={(id, type) => { go(type === 'diagnostic' ? 'diagnostic' : 'learn'); setReviewId(id); void load(); }}/> :
                <>
     {view === 'home' && <Dashboard account={account} lang={lang} navigate={navigate}/>}
     {view === 'profile' && <ProfileView account={account} lang={lang} setLang={changeLang} onDirty={setDirty} onUpdate={a => setAccount(a)} showCollection={profileCollection} onShop={() => navigate('shop')}/>}
     {view === 'diagnostic' && <><Heading title={t('diagnostic')} subtitle={t('diagSub')}/><NisDiagnostics lang={lang} grade={account.profile.level} onOpen={setRunId} reviewId={reviewId} onReviewShown={() => setReviewId(null)}/></>}
     {view === 'learn' && <Study account={account} lang={lang} refresh={load} onRun={setRunId} reviewId={reviewId} onReviewShown={() => setReviewId(null)}/>}
     {view === 'progress' && <ProgressView account={account} lang={lang}/>}
     {view === 'admin' && user?.role === 'admin' && <AdminPage lang={lang}/>}
     {view === 'shop' && <KyomeiShop shop={account.shop} lang={lang} onUpdate={shop => setAccount(current => current ? { ...current, shop } : current)} onEarn={() => navigate('learn')} onCollection={() => { navigate('profile'); setProfileCollection(true); }}/>}
     {view === 'physics' && <PhysicsHub key={physicsVisit} lang={lang} level={account.profile.level} initialModuleId={physicsModuleId} simulation={<Motion lang={lang} embedded/>}/>}
    </>}
  </main></div><FocusTimer lang={lang}/><Toaster position="bottom-right" richColors/>
  <AlertDialog open={pendingNav !== null} onOpenChange={v => {
            if (!v)
                setPendingNav(null);
        }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{dirty ? t('unsaved') : t('exitTitle')}</AlertDialogTitle><AlertDialogDescription>{dirty ? t('discardInfo') : t('exitInfo')}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t('cancel')}</AlertDialogCancel><AlertDialogAction onClick={() => {
            if (pendingNav)
                go(pendingNav);
            setPendingNav(null);
        }}>{dirty ? t('discard') : t('exit')}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </SidebarProvider></FocusProvider>;
}
function ProfileView({ account, lang, setLang, onDirty, onUpdate, onShop, showCollection }: {
    showCollection: boolean;
    onShop: () => void;
    account: Account;
    lang: Lang;
    setLang: (l: Lang) => void;
    onDirty: (b: boolean) => void;
    onUpdate: (a: Account) => void;
}) {
    const t = useT(lang), [draft, setDraft] = useState({ ...account.profile, lang }), [saving, setSaving] = useState(false), [photoBusy, setPhotoBusy] = useState(false), [error, setError] = useState(''), [status, setStatus] = useState('');
    const input = useRef<HTMLInputElement>(null);
    const changed = JSON.stringify(draft) !== JSON.stringify(account.profile);
    useEffect(() => {
        if (!showCollection) return;
        const heading = document.getElementById('my-collection-heading');
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: 'start' });
    }, [showCollection]);
    useEffect(() => { onDirty(changed); }, [changed, onDirty]);
    useEffect(() => { setDraft(v => ({ ...v, lang })); }, [lang]);
    const edit = (key: keyof Profile, value: string) => { setDraft(v => ({ ...v, [key]: value })); setStatus(''); setError(''); };
    async function save(e: FormEvent) {
        e.preventDefault();
        const validated = validateProfile(draft);
        if (typeof validated === 'string') {
            setError(validated);
            return;
        }
        setSaving(true);
        setError('');
        try {
            const result = await api<{
                profile: Profile;
            }>('profile', send(validated, 'PUT'));
            onUpdate({ ...account, profile: result.profile });
            setDraft(result.profile);
            setStatus('saved');
            toast.success(t('saved'));
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setSaving(false);
        }
    }
    async function photo(file: File | null, remove = false) {
        if (!file && !remove)
            return;
        setPhotoBusy(true);
        setError('');
        try {
            let options: RequestInit = { method: 'DELETE' };
            if (file) {
                if (file.size > PHOTO_INPUT_MAX)
                    throw new Error('photo_size');
                if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
                    throw new Error('photo_type');
                const form = new FormData();
                form.set('photo', await shrinkPhoto(file), 'photo.jpg');
                options = { method: 'POST', body: form };
            }
            const r = await api<{
                photo: string | null;
            }>('photo', options);
            onUpdate({ ...account, photo: r.photo });
            toast.success(t('saved'));
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setPhotoBusy(false);
            if (input.current)
                input.current.value = '';
        }
    }
    const field = (key: keyof Profile, opts: {
        textarea?: boolean;
        type?: string;
        placeholder?: string;
        wide?: boolean;
    } = {}) => <label className={'field ' + (opts.wide ? 'span-two' : '')} htmlFor={'profile-' + key} key={key}><span>{t(key)}{key === 'name' ? ' *' : ''}</span>{opts.textarea ? <textarea id={'profile-' + key} value={draft[key]} maxLength={profileLimits[key]} rows={key === 'bio' ? 5 : 3} onChange={e => edit(key, e.target.value)} placeholder={opts.placeholder}/> : <input id={'profile-' + key} type={opts.type || 'text'} value={draft[key]} maxLength={profileLimits[key]} onChange={e => edit(key, e.target.value)} autoComplete={key === 'name' ? 'name' : key === 'phone' ? 'tel' : key === 'city' ? 'address-level2' : undefined} required={key === 'name'} min={key === 'hours' ? 0 : undefined} max={key === 'hours' ? 60 : undefined} placeholder={opts.placeholder} aria-describedby={key === 'phone' ? 'phone-note' : undefined}/>}{opts.textarea && <small className="character-count">{draft[key].length} / {profileLimits[key]}</small>}</label>;
    return <><Heading title={t('profile')} subtitle={t('profileSub')}/><div className="profile-layout"><aside className="profile-summary"><section className="card identity-card"><div className="profile-cover"/><Avatar name={draft.name} photo={account.photo} large/><h2>{draft.name || t('name')}</h2><p>{draft.school || t('school')}</p>{draft.classCourse && <p className="profile-course">{draft.classCourse}</p>}{draft.city && <span className="location"><MapPin size={16}/>{draft.city}</span>}<div className="profile-photo-actions"><input ref={input} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" aria-label={t('upload')} disabled={photoBusy || saving} onChange={e => void photo(e.target.files?.[0] || null)}/><button className="secondary" onClick={() => input.current?.click()} disabled={photoBusy || saving}><Upload size={16}/>{photoBusy ? t('saving') : t('upload')}</button>{account.photo && <button className="text-button" onClick={() => void photo(null, true)} disabled={photoBusy || saving}><Trash2 size={15}/>{t('removePhoto')}</button>}<small>{t('photoInfo')}</small></div></section><section className="card privacy-note"><ShieldCheck /><div><strong>{t('privateProfile')}</strong><p>{t('progressSaved')}</p></div></section></aside>
 <form className="card profile-editor" onSubmit={save}><fieldset disabled={saving || photoBusy}><h2><UserRound />{t('about')}</h2><div className="form-grid">{field('name')}{field('city')}{field('school', { wide: true })}{field('classCourse')}<label className="field" htmlFor="profile-level"><span>{t('level')}</span><Level id="profile-level" value={draft.level} onChange={v => edit('level', v)} lang={lang}/></label>{field('interests', { wide: true })}</div><div className="form-section"><h2><Target />{t('goal')}</h2><div className="form-grid">{field('goal', { textarea: true, wide: true, placeholder: t('goalEmpty') })}{field('hours', { type: 'number' })}<label className="field"><span>{t('language')}</span><Language lang={lang} onChange={setLang}/></label>{field('bio', { textarea: true, wide: true })}</div></div><div className="form-section"><h2><Phone />{t('phone')}</h2>{field('phone', { type: 'tel', placeholder: '+7 700 123 45 67' })}<p className="field-note" id="phone-note">{t('phoneInfo')}</p></div></fieldset><div className="save-bar"><p aria-live="polite" className={error ? 'error-text' : 'muted'}>{error ? t(error) : status ? t(status) : changed ? t('unsaved') : t('saved')}</p><button className="primary" type="submit" disabled={saving || photoBusy || !changed}><Save size={18}/>{saving ? t('saving') : t('save')}</button></div><div className="account-info"><ShieldCheck size={18}/><div><strong>{t('signed')}</strong><span>{account.email}</span></div><a href="/" onClick={signOutClick}>{t('signout')}</a></div></form></div><ShopCollection shop={account.shop} lang={lang} onShop={onShop}/></>;
}
function Study({ account, lang, refresh, onRun, reviewId, onReviewShown }: {
    account: Account;
    lang: Lang;
    refresh: () => Promise<void>;
    onRun: (runId: string) => void;
    reviewId: string | null;
    onReviewShown: () => void;
}) {
    const t = useT(lang), [tab, setTab] = useState('plan');
    return <><Heading title={t('learn')} subtitle={t('learnSub')}/><Tabs value={tab} onValueChange={setTab}><TabsList className="view-tabs"><TabsTrigger value="plan">{t('dailyBlock')}</TabsTrigger><TabsTrigger value="pause">{t('freezing')}</TabsTrigger></TabsList>
    <TabsContent value="plan"><NisBlocks lang={lang} onOpen={onRun} reviewId={reviewId} onReviewShown={onReviewShown}/></TabsContent>
    <TabsContent value="pause"><NisFreezes lang={lang} nis={account.nis} onChange={refresh}/></TabsContent></Tabs></>;
}
function ProgressView({ account, lang }: {
    account: Account;
    lang: Lang;
}) {
    const t = useT(lang), n = account.nis;
    const cards = [{ label: 'answers', value: n.answers, Icon: ClipboardCheck }, { label: 'accuracy', value: (n.answers ? Math.round(n.correct / n.answers * 100) : 0) + '%', Icon: Target }, { label: 'streakTitle', value: n.streak, Icon: Flame }];
    return <><Heading title={t('progress')} subtitle={t('progressSub')}/><div className="stats-grid">{cards.map(({ label, value, Icon }) => <div className="card stat" key={label}><span className="stat-icon"><Icon /></span><div><p>{t(label)}</p><strong>{value}</strong></div></div>)}</div>
    <div className="two-columns"><section className="card"><h2>{t('calendar')}</h2><p className="nis-streak"><Flame size={18}/><strong>{n.streak}</strong> {lang === 'ru' ? pluralRu(n.streak, 'день подряд с законченным блоком', 'дня подряд с законченным блоком', 'дней подряд с законченным блоком') : t('streakDays')}</p><Calendar account={account} lang={lang}/><p className="field-note">{t('calendarNote')}</p></section>
    <section className="card wallet"><span className="eyebrow">{CURRENCY_NAME}</span><strong>{account.shop.balance}</strong><p>{t('kyomeiRule')}</p></section></div>
    <FocusStats lang={lang}/></>;
}
function Calendar({ account, lang }: {
    account: Account;
    lang: Lang;
}) { const t = useT(lang), [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); }), days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), offset = (month.getDay() + 6) % 7; const dayKey = (day: string) => { const [y, m, d] = day.split('-').map(Number); return [y, m - 1, d].join('-'); }; const blockDays = new Set(account.nis.days.map(dayKey)); const frozenDays = new Set(account.nis.freezes.map(f => dayKey(f.day))); return <><div className="calendar-heading"><button className="icon-button" aria-label={t('previousMonth')} onClick={() => setMonth(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))}><ChevronLeft /></button><strong>{new Intl.DateTimeFormat(locales[lang], { month: 'long', year: 'numeric' }).format(month)}</strong><button className="icon-button" aria-label={t('nextMonth')} onClick={() => setMonth(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))}><ChevronRight /></button></div><div className="calendar">{Array.from({ length: 7 }, (_, i) => <span className="day-name" key={'w' + i}>{new Intl.DateTimeFormat(locales[lang], { weekday: 'short' }).format(new Date(2026, 8, 21 + i))}</span>)}{Array.from({ length: offset }, (_, i) => <span key={'b' + i}/>)}{Array.from({ length: days }, (_, i) => { const key = [month.getFullYear(), month.getMonth(), i + 1].join('-'); return <span className={'calendar-day ' + (blockDays.has(key) ? 'studied' : frozenDays.has(key) ? 'frozen' : '')} key={i} title={blockDays.has(key) ? t('blockDay') : frozenDays.has(key) ? t('frozenDay') : undefined}>{i + 1}</span>; })}</div></>; }
function Motion({ lang, embedded = false }: {
    lang: Lang;
    embedded?: boolean;
}) {
    const t = useT(lang), [v, setV] = useState(4), [a, setA] = useState(2), [time, setTime] = useState(5);
    const x = v * time + .5 * a * time * time, endV = v + a * time;
    const points = Array.from({ length: 101 }, (_, i) => { const n = time * i / 100; return { t: n, x: v * n + .5 * a * n * n }; });
    const lo = Math.min(0, ...points.map(p => p.x)), hi = Math.max(1, ...points.map(p => p.x)), xMap = (n: number) => 60 + n / Math.max(time, .01) * 500, yMap = (n: number) => 225 - (n - lo) / (hi - lo) * 185;
    const path = points.map((p, i) => (i ? 'L' : 'M') + xMap(p.t).toFixed(2) + ' ' + yMap(p.x).toFixed(2)).join(' ');
    return <>{!embedded && <Heading title={t('physics')} subtitle={t('physicsSub')}/>}<div className="two-columns simulation"><section className="card"><h2>{t('motion')}</h2><p>{t('motionInfo')}</p>{[{ key: 'velocity', value: v, min: -20, max: 20, step: .5, set: setV, unit: unitLabel('m/s', lang) }, { key: 'acceleration', value: a, min: -10, max: 10, step: .5, set: setA, unit: unitLabel('m/s²', lang) }, { key: 'time', value: time, min: .1, max: 20, step: .1, set: setTime, unit: unitLabel('s', lang) }].map(p => <div className="range-field" key={p.key}><label htmlFor={'motion-' + p.key}>{t(p.key)}<input id={'motion-' + p.key} type="number" value={p.value} min={p.min} max={p.max} step={p.step} onChange={e => {
                const n = Number(e.target.value);
                if (Number.isFinite(n))
                    p.set(Math.min(p.max, Math.max(p.min, n)));
            }}/><span>{p.unit}</span></label><Slider min={p.min} max={p.max} step={p.step} value={[p.value]} onValueChange={v => p.set(v[0])} aria-label={t(p.key)}/></div>)}<button className="secondary" onClick={() => { setV(4); setA(2); setTime(5); }}><RotateCcw size={17}/>{t('reset')}</button></section><section className="card"><h2>x(t) = v₀t + ½at²</h2><svg className="motion-chart" viewBox="0 0 610 275" role="img" aria-label={t('position') + ' x(t)'}><text x="12" y="20">x ({unitLabel('m', lang)})</text>{Array.from({ length: 5 }, (_, i) => { const n = lo + (hi - lo) * i / 4; return <g key={i}><line x1="60" y1={yMap(n)} x2="560" y2={yMap(n)} stroke="#dce8f6"/><text x="48" y={yMap(n) + 5} textAnchor="end">{n.toFixed(1)}</text><text x={60 + i * 125} y="250" textAnchor="middle">{(time * i / 4).toFixed(1)}</text></g>; })}<line x1="60" x2="560" y1={yMap(0)} y2={yMap(0)} stroke="#90a9d1"/><path d={path} fill="none" stroke="#087cff" strokeWidth="3.5"/><circle cx={xMap(time)} cy={yMap(x)} r="6" fill="#087cff"/><text x="582" y="250">t ({unitLabel('s', lang)})</text></svg><div className="simulation-values"><div><span>{t('position')}</span><strong>{x.toFixed(2)} {unitLabel('m', lang)}</strong></div><div><span>{t('finalVelocity')}</span><strong>{endV.toFixed(2)} {unitLabel('m/s', lang)}</strong></div></div><p className="field-note">{t('positionNote')}</p></section></div></>;
}
