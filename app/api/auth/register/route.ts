import { database, protect, payload, json, failure, ApiError } from '@/lib/server';
import { defaultProfile } from '@/lib/profile';
import { createSession, isAdminEmail, newPasswordRecord, normalizeEmail, sessionCookie, PASSWORD_MAX, PASSWORD_MIN } from '@/lib/auth';

const GRADES = ['7', '8', '9', '10', '11', '12'];

export async function POST(req: Request) {
  try {
    protect(req);
    const body = await payload(req);
    const email = normalizeEmail(body.email);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const grade = String(body.grade ?? '');
    const lang = ['ru', 'kk', 'en'].includes(body.lang) ? body.lang : 'ru';
    if (!email) throw new ApiError('invalid_email');
    if (!name || name.length > 60) throw new ApiError('invalid_name');
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) throw new ApiError('invalid_password');
    if (!GRADES.includes(grade)) throw new ApiError('invalid_grade');
    const db = database();
    if (await db.prepare('SELECT 1 FROM users WHERE email=?').bind(email).first()) throw new ApiError('email_taken', 409);
    const id = crypto.randomUUID(), now = Date.now(), pw = await newPasswordRecord(password);
    const profile = { ...defaultProfile(name), level: grade, lang };
    try {
      await db.batch([
        db.prepare('INSERT INTO users (id,email,name,password_hash,password_salt,password_iterations,role,created_at) VALUES (?,?,?,?,?,?,?,?)')
          .bind(id, email, name, pw.hash, pw.salt, pw.iterations, isAdminEmail(email) ? 'admin' : 'student', now),
        db.prepare('INSERT INTO profiles (user_id,data,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING')
          .bind(id, JSON.stringify(profile), now),
      ]);
    } catch {
      // A concurrent registration with the same email hits the unique index.
      throw new ApiError('email_taken', 409);
    }
    const token = await createSession(id);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'Set-Cookie': sessionCookie(token, req) } });
  } catch (e) { return failure(e); }
}
