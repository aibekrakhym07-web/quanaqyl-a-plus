import { identity, json, failure, ApiError } from '@/lib/server';
import { blockReview } from '@/lib/runs';
// GET ?id=<run>: review of a finished block (answers, right answers, solutions).
export async function GET(req: Request) {
  try {
    const u = await identity();
    const id = new URL(req.url).searchParams.get('id');
    if (!id) throw new ApiError('invalid_input');
    return json({ review: await blockReview(u.userId, id) });
  } catch (e) { return failure(e); }
}
