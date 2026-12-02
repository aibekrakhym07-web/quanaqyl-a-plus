'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import Image from 'next/image';
import { Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { tr } from '@/lib/i18n';
import type { Lang } from '@/lib/catalog-base';
import { GRADES } from '@/lib/rules';

type Mode = 'login' | 'register';

export function gradeLabel(grade: string, lang: Lang) {
  return lang === 'en' ? `Grade ${grade}` : lang === 'kk' ? `${grade}-сынып` : `${grade} класс`;
}

export default function AuthForm({ lang, languageControl }: { lang: Lang; languageControl: ReactNode }) {
  const t = (key: string) => tr(key, lang);
  const [mode, setMode] = useState<Mode>('register');
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [grade, setGrade] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [show, setShow] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (mode === 'register' && !grade) { setError('invalid_grade'); return; }
    setBusy(true);
    try {
      const body = mode === 'register' ? { name, email, password, grade, lang } : { email, password };
      const response = await fetch('/api/auth/' + mode, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || 'error');
      location.reload();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const switchMode = (next: Mode) => { setMode(next); setError(''); };

  return <div className="login-page"><div className="login-language">{languageControl}</div>
    <section className="card login-card auth-card">
      <Image className="login-logo" src="/assets/logo.webp" alt="QuanAQYL A+" width={600} height={200} priority unoptimized/>
      <div className="eyebrow">QUANAQYL A+</div>
      <h1>{t(mode === 'register' ? 'authRegisterTitle' : 'authLoginTitle')}</h1>
      <div className="auth-tabs" role="tablist" aria-label={t('authModes')}>
        <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')}>{t('authRegister')}</button>
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>{t('authLogin')}</button>
      </div>
      <form className="auth-form" onSubmit={submit}><fieldset disabled={busy}>
        {mode === 'register' && <label className="field" htmlFor="auth-name"><span>{t('authName')}</span><input id="auth-name" value={name} onChange={e => setName(e.target.value)} maxLength={60} autoComplete="name" required/></label>}
        <label className="field" htmlFor="auth-email"><span>{t('authEmail')}</span><input id="auth-email" type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={120} autoComplete="email" required/></label>
        <label className="field" htmlFor="auth-password"><span>{t('authPassword')}</span><span className="password-wrap"><input id="auth-password" type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} minLength={mode === 'register' ? 8 : 1} maxLength={100} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required/><button type="button" className="password-eye" onClick={() => setShow(v => !v)} aria-label={show ? (lang === 'ru' ? 'Скрыть пароль' : lang === 'kk' ? 'Құпиясөзді жасыру' : 'Hide password') : (lang === 'ru' ? 'Показать пароль' : lang === 'kk' ? 'Құпиясөзді көрсету' : 'Show password')} aria-pressed={show}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></span>{mode === 'register' && <small>{t('authPasswordRule')}</small>}</label>
        {mode === 'register' && <div className="field"><span id="auth-grade-label">{t('authGrade')}</span><div className="auth-grades" role="radiogroup" aria-labelledby="auth-grade-label">{GRADES.map(g => <button type="button" role="radio" aria-checked={grade === g} key={g} className={grade === g ? 'selected' : ''} onClick={() => setGrade(g)}>{gradeLabel(g, lang)}</button>)}</div></div>}
        <p role="alert" className="error-text auth-error">{error ? t(error) : ''}</p>
        <button className="primary auth-submit" type="submit">{mode === 'register' ? <UserPlus size={19}/> : <LogIn size={19}/>}{busy ? t('saving') : t(mode === 'register' ? 'authRegisterButton' : 'authLoginButton')}</button>
      </fieldset></form>
      <p className="muted">{t('loginNote')}</p>
    </section></div>;
}
