import { env } from 'cloudflare:workers';
import { getSessionUser } from '@/lib/auth';
import { defaultProfile } from '@/lib/profile';
import { getShopState } from '@/lib/shop-server';
import { settleDays, streakSummary } from '@/lib/kyomei';
export function database() { const db = (env as any).DB as D1Database; if (!db)
    throw new Error('Storage unavailable'); return db; }
export async function identity() { const u = await getSessionUser(); if (!u)
    throw new ApiError('unauthorized', 401); return u; }
export async function requireAdmin() { const u = await identity(); if (u.role !== 'admin')
    throw new ApiError('forbidden', 403); return u; }
export class ApiError extends Error {
    constructor(message: string, public status = 400) { super(message); }
}
export function json(data: unknown, status = 200) { return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } }); }
export function failure(e: unknown) { if (e instanceof ApiError)
    return json({ error: e.message }, e.status); console.error('Account operation failed', e); return json({ error: 'storage_unavailable' }, 503); }
export function protect(req: Request) { const origin = req.headers.get('origin'); if (origin && origin !== new URL(req.url).origin)
    throw new ApiError('forbidden', 403); if (req.headers.get('sec-fetch-site') === 'cross-site')
    throw new ApiError('forbidden', 403); }
export async function limitedBody(req: Request, max = 65536) {
    if (Number(req.headers.get('content-length') || 0) > max)
        throw new ApiError('too_large', 413);
    if (!req.body)
        return new Uint8Array();
    const reader = req.body.getReader(), chunks: Uint8Array[] = [];
    let size = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            size += value.byteLength;
            if (size > max) {
                await reader.cancel();
                throw new ApiError('too_large', 413);
            }
            chunks.push(value);
        }
    }
    finally {
        reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return bytes;
}
export async function payload(req: Request) {
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
        throw new ApiError('invalid_input', 415);
    const str = new TextDecoder().decode(await limitedBody(req));
    try {
        const value = JSON.parse(str);
        if (!value || typeof value !== 'object' || Array.isArray(value))
            throw new Error();
        return value;
    }
    catch {
        throw new ApiError('invalid_input');
    }
}
export async function ensureProfile(user: {
    userId: string;
    displayName: string;
}) { const data = defaultProfile(user.displayName); await database().prepare('INSERT INTO profiles (user_id,data,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(user.userId, JSON.stringify(data), Date.now()).run(); }
export async function account(user: {
    userId: string;
    displayName: string;
    email: string;
}) { await ensureProfile(user); await settleDays().catch(e => console.error('Nightly share failed, retried on the next request', e)); const db = database(); const [p, shop, nis] = await Promise.all([db.prepare('SELECT data,photo_key,updated_at FROM profiles WHERE user_id=?').bind(user.userId).first<any>(), getShopState(db, user.userId), streakSummary(user.userId)]); return { nis, shop, profile: { ...defaultProfile(user.displayName), ...JSON.parse(p.data) }, photo: p.photo_key ? '/api/photo?v=' + p.updated_at : null, email: user.email }; }
