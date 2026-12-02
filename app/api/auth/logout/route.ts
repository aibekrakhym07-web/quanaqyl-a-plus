import { protect, failure } from '@/lib/server';
import { clearedCookie, deleteSession, readToken } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    protect(req);
    const token = readToken(req.headers.get('cookie'));
    if (token) await deleteSession(token);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'Set-Cookie': clearedCookie(req) } });
  } catch (e) { return failure(e); }
}
