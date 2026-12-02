import { env } from 'cloudflare:workers';
import { headers } from 'next/headers';

export type SessionUser = {
  userId: string;
  displayName: string;
  email: string;
  role: 'student' | 'admin';
};

export const SESSION_COOKIE = 'qa_session';
export const SESSION_DAYS = 30;
// PBKDF2 cost. Stored per user, so it can be raised later without breaking old accounts.
// Kept moderate because the Workers free plan limits CPU time per request.
export const PASSWORD_ITERATIONS = 20000;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 100;

function database() {
  const db = (env as any).DB as D1Database;
  if (!db) throw new Error('Storage unavailable');
  return db;
}

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function fromBase64(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return toBase64(new Uint8Array(bits));
}

export async function newPasswordRecord(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { hash: await hashPassword(password, salt, PASSWORD_ITERATIONS), salt: toBase64(salt), iterations: PASSWORD_ITERATIONS };
}

// Compare two strings without an early exit, so timing does not leak the match length.
function sameString(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(password: string, record: { password_hash: string; password_salt: string; password_iterations: number }) {
  const hash = await hashPassword(password, fromBase64(record.password_salt), record.password_iterations);
  return sameString(hash, record.password_hash);
}

async function tokenHash(token: string) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(token)));
}

export function normalizeEmail(value: unknown) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function isAdminEmail(email: string) {
  const list = String((env as any).ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(email);
}

export async function createSession(userId: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const now = Date.now();
  await database().prepare('INSERT INTO sessions (token_hash,user_id,created_at,expires_at) VALUES (?,?,?,?)')
    .bind(await tokenHash(token), userId, now, now + SESSION_DAYS * 86400000).run();
  return token;
}

export function sessionCookie(token: string, req: Request) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}

export function clearedCookie(req: Request) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function readToken(cookieHeader: string | null) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return rest.join('=') || null;
  }
  return null;
}

export async function deleteSession(token: string) {
  await database().prepare('DELETE FROM sessions WHERE token_hash=?').bind(await tokenHash(token)).run();
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = readToken((await headers()).get('cookie'));
  if (!token) return null;
  const row = await database().prepare(
    'SELECT u.id,u.email,u.name,u.role,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?'
  ).bind(await tokenHash(token)).first<{ id: string; email: string; name: string; role: string; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) return null;
  // ADMIN_EMAILS also promotes accounts registered before the email was added to it; the role is saved,
  // so a mentor is not counted as a student who missed the day in the nightly share.
  if (row.role !== 'admin' && isAdminEmail(row.email)) {
    await database().prepare("UPDATE users SET role='admin' WHERE id=?").bind(row.id).run();
    row.role = 'admin';
  }
  return { userId: row.id, email: row.email, displayName: row.name, role: row.role === 'admin' ? 'admin' : 'student' };
}
