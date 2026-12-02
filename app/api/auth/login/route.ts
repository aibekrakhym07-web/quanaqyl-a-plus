import { database, protect, payload, failure, ApiError } from '@/lib/server';
import { createSession, normalizeEmail, sessionCookie, verifyPassword, PASSWORD_MAX } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    protect(req);
    const body = await payload(req);
    const email = normalizeEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password || password.length > PASSWORD_MAX) throw new ApiError('invalid_credentials', 401);
    const user = await database().prepare('SELECT id,password_hash,password_salt,password_iterations FROM users WHERE email=?')
      .bind(email).first<{ id: string; password_hash: string; password_salt: string; password_iterations: number }>();
    if (!user || !(await verifyPassword(password, user))) throw new ApiError('invalid_credentials', 401);
    const token = await createSession(user.id);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'Set-Cookie': sessionCookie(token, req) } });
  } catch (e) { return failure(e); }
}
