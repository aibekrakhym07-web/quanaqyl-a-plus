import { identity, database, ensureProfile, protect, json, failure, ApiError, limitedBody } from '@/lib/server';

// The browser shrinks photos to 256x256 JPEG before upload (lib/photo-shrink.ts), so a stored
// photo is ~20-40 KB; this cap only stops uploads that skipped the shrinking.
const MAX_PHOTO_BYTES = 300000;

function toBase64(bytes: Uint8Array) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
}
function fromBase64(text: string) {
    const s = atob(text), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++)
        out[i] = s.charCodeAt(i);
    return out;
}

export async function GET() { try {
    const u = await identity();
    const p = await database().prepare('SELECT mime,data FROM photos WHERE user_id=?').bind(u.userId).first<{ mime: string; data: string }>();
    if (!p)
        return new Response(null, { status: 404 });
    // The URL carries ?v=<updated_at>, so a new photo always gets a new URL.
    return new Response(fromBase64(p.data), { headers: { 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
}
catch (e) {
    return failure(e);
} }
export async function POST(req: Request) { try {
    protect(req);
    const u = await identity();
    let data: FormData;
    try {
        const bytes = await limitedBody(req, MAX_PHOTO_BYTES + 20000);
        data = await new Response(bytes.buffer as ArrayBuffer, { headers: { 'Content-Type': req.headers.get('content-type') || '' } }).formData();
    }
    catch (e) {
        if (e instanceof ApiError)
            throw new ApiError('photo_size', 413);
        throw new ApiError('photo_type');
    }
    const file = data.get('photo');
    if (!(file instanceof File) || file.size > MAX_PHOTO_BYTES || file.size === 0)
        throw new ApiError('photo_size');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const png = bytes.length > 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
    const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const webp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    const type = png ? 'image/png' : jpg ? 'image/jpeg' : webp ? 'image/webp' : null;
    if (!type || file.type !== type)
        throw new ApiError('photo_type');
    await ensureProfile(u);
    const db = database(), stamp = Date.now();
    await db.batch([
        db.prepare('INSERT INTO photos (user_id,mime,data,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET mime=excluded.mime,data=excluded.data,updated_at=excluded.updated_at')
            .bind(u.userId, type, toBase64(bytes), stamp),
        db.prepare("UPDATE profiles SET photo_key='d1',updated_at=? WHERE user_id=?").bind(stamp, u.userId),
    ]);
    return json({ photo: '/api/photo?v=' + stamp });
}
catch (e) {
    return failure(e);
} }
export async function DELETE(req: Request) { try {
    protect(req);
    const u = await identity();
    const db = database();
    await db.batch([
        db.prepare('DELETE FROM photos WHERE user_id=?').bind(u.userId),
        db.prepare('UPDATE profiles SET photo_key=NULL,updated_at=? WHERE user_id=?').bind(Date.now(), u.userId),
    ]);
    return json({ photo: null });
}
catch (e) {
    return failure(e);
} }
