// Kyōmei rewards and streak (prompt 2, item 7).
// - The first block finished in a day earns BLOCK_REWARD (award key "block:YYYY-MM-DD").
// - After a day ends, the reward of every student who did not finish a block that day is shared
//   between those who did (award key "share:YYYY-MM-DD"). Workers cron does not fit the Vinext
//   entry, so the "nightly job" runs lazily: the first request after midnight settles every
//   finished day once. The settlements table makes it idempotent and safe under concurrency.
import { ApiError, database } from './server';
import { ADMIN_FREEZE_RANGE_DAYS, BLOCK_REWARD, DAY_OFFSET_MINUTES, FREEZE_AHEAD_DAYS, FREEZES_PER_MONTH, SETTLE_MAX_DAYS, SHARE_CAP_PER_DAY } from './rules';

const DAY_MS = 86400000;
const OFFSET_MS = DAY_OFFSET_MINUTES * 60000;

/** Local (Astana) day of a timestamp as YYYY-MM-DD. */
export function dayKey(ms: number) {
  return new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
}
/** UTC timestamp when a local day starts. */
function dayStart(day: string) {
  return Date.parse(day + 'T00:00:00Z') - OFFSET_MS;
}
function nextDay(day: string) {
  return new Date(Date.parse(day + 'T00:00:00Z') + DAY_MS).toISOString().slice(0, 10);
}

/** The daily block reward as a statement, run in the same batch that finishes the block (so a block is never
 *  finished without its reward). Only the first finished block of the day inserts a row. */
export function blockRewardStatement(db: D1Database, userId: string, finishedAt: number) {
  return db.prepare('INSERT INTO awards (user_id,key,amount,created_at) VALUES (?,?,?,?) ON CONFLICT(user_id,key) DO NOTHING')
    .bind(userId, 'block:' + dayKey(finishedAt), BLOCK_REWARD, finishedAt);
}

/** Share the rewards of students who missed a day between those who finished a block. */
export async function settleDays(now = Date.now()) {
  const db = database();
  const today = dayKey(now);
  const last = await db.prepare('SELECT MAX(day) AS day FROM settlements').first<{ day: string | null }>();
  let day = last?.day ? nextDay(last.day) : null;
  if (!day) {
    const first = await db.prepare("SELECT MIN(created_at) AS t FROM users WHERE role='student'").first<{ t: number | null }>();
    if (!first?.t) return;
    day = dayKey(first.t);
  }
  const oldest = dayKey(now - SETTLE_MAX_DAYS * DAY_MS);
  if (day < oldest) day = oldest;
  for (; day < today; day = nextDay(day)) {
    const end = dayStart(nextDay(day));
    const [students, finishers, frozen] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='student' AND created_at < ?").bind(end).first<{ n: number }>(),
      db.prepare("SELECT a.user_id FROM awards a JOIN users u ON u.id=a.user_id WHERE a.key=? AND u.role='student'").bind('block:' + day).all<{ user_id: string }>(),
      // A frozen day does not require a block, so a frozen student is not counted as missed.
      db.prepare("SELECT COUNT(*) AS n FROM freezes f JOIN users u ON u.id=f.user_id WHERE f.day=? AND u.role='student' AND NOT EXISTS (SELECT 1 FROM awards a WHERE a.user_id=f.user_id AND a.key=?)").bind(day, 'block:' + day).first<{ n: number }>(),
    ]);
    const done = finishers.results.map(r => r.user_id);
    const missed = Math.max(0, (students?.n ?? 0) - done.length - (frozen?.n ?? 0));
    let share = done.length ? Math.floor(missed * BLOCK_REWARD / done.length) : 0;
    if (SHARE_CAP_PER_DAY !== null) share = Math.min(share, SHARE_CAP_PER_DAY);
    // Claim the day and pay in one batch: D1 runs it as a transaction, so a failure leaves neither the claim nor the
    // payments, and the next request settles the day again. Awards are unique per user and day: no double pay.
    await db.batch([
      db.prepare('INSERT INTO settlements (day,students,finishers,share,created_at) VALUES (?,?,?,?,?) ON CONFLICT(day) DO NOTHING')
        .bind(day, students?.n ?? 0, done.length, share, now),
      ...(share ? done.map(userId => db.prepare('INSERT INTO awards (user_id,key,amount,created_at) VALUES (?,?,?,?) ON CONFLICT(user_id,key) DO NOTHING')
        .bind(userId, 'share:' + day, share, now)) : []),
    ]);
  }
}

export type Freeze = { day: string; addedBy: string; createdAt: number };
export type Streak = { streak: number; todayDone: boolean; todayFrozen: boolean; days: string[]; freezes: Freeze[]; freezesLeft: number; correct: number; answers: number; diagnosed: boolean };

/** Days in a row with a finished block. A frozen day keeps the streak without adding to it;
 *  today does not break it before the day is over. */
export function countStreak(done: Set<string>, frozen: Set<string>, now = Date.now()) {
  let streak = 0;
  for (let i = 0, t = now; i < 800; i++, t -= DAY_MS) {
    const day = dayKey(t);
    if (done.has(day)) streak++;
    else if (frozen.has(day) || i === 0) continue;
    else break;
  }
  return streak;
}

/** Self-added freezes left in the month of a day (YYYY-MM-DD). */
async function freezesLeft(userId: string, day: string) {
  const used = await database().prepare("SELECT COUNT(*) AS n FROM freezes WHERE user_id=? AND added_by='self' AND substr(day,1,7)=?")
    .bind(userId, day.slice(0, 7)).first<{ n: number }>();
  return Math.max(0, FREEZES_PER_MONTH - (used?.n ?? 0));
}

/** Freeze a day. by = 'self' (limited per month, today or ahead) or the mentor's email. */
export async function addFreeze(userId: string, day: unknown, by: string, now = Date.now()) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day + 'T00:00:00Z'))) throw new ApiError('invalid_input');
  const today = dayKey(now);
  if (by === 'self') {
    if (day < today || day > dayKey(now + FREEZE_AHEAD_DAYS * DAY_MS)) throw new ApiError('freeze_range');
    // the monthly limit is checked inside the insert below (race-safe); no pre-check, so a repeated day says freeze_exists
  } else if (day < dayKey(now - ADMIN_FREEZE_RANGE_DAYS * DAY_MS) || day > dayKey(now + ADMIN_FREEZE_RANGE_DAYS * DAY_MS)) {
    throw new ApiError('freeze_range');
  }
  const result = by === 'self'
    ? await database().prepare("INSERT INTO freezes (user_id,day,added_by,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM freezes WHERE user_id=? AND added_by='self' AND substr(day,1,7)=?) < ? ON CONFLICT(user_id,day) DO NOTHING")
      .bind(userId, day, by, now, userId, day.slice(0, 7), FREEZES_PER_MONTH).run()
    : await database().prepare('INSERT INTO freezes (user_id,day,added_by,created_at) VALUES (?,?,?,?) ON CONFLICT(user_id,day) DO NOTHING')
      .bind(userId, day, by, now).run();
  if (!result.meta.changes) {
    const exists = await database().prepare('SELECT 1 FROM freezes WHERE user_id=? AND day=?').bind(userId, day).first();
    throw exists ? new ApiError('freeze_exists', 409) : new ApiError('freeze_limit');
  }
}

export async function streakSummary(userId: string, now = Date.now()): Promise<Streak> {
  const db = database();
  const [blocks, totals, diag, frz] = await db.batch([
    db.prepare("SELECT substr(key,7) AS day FROM awards WHERE user_id=? AND key LIKE 'block:%' ORDER BY key DESC LIMIT 400").bind(userId),
    db.prepare('SELECT COUNT(*) AS answers, COALESCE(SUM(correct),0) AS correct FROM run_answers WHERE user_id=?').bind(userId),
    db.prepare("SELECT 1 AS ok FROM runs WHERE user_id=? AND type='diagnostic' AND status='done' LIMIT 1").bind(userId),
    db.prepare('SELECT day, added_by AS addedBy, created_at AS createdAt FROM freezes WHERE user_id=? ORDER BY day DESC LIMIT 200').bind(userId),
  ]);
  const days = (blocks.results as { day: string }[]).map(r => r.day);
  const freezes = frz.results as Freeze[];
  const done = new Set(days), frozen = new Set(freezes.map(f => f.day));
  const today = dayKey(now);
  const { answers, correct } = totals.results[0] as { answers: number; correct: number };
  return { streak: countStreak(done, frozen, now), todayDone: done.has(today), todayFrozen: frozen.has(today), days, freezes,
    freezesLeft: await freezesLeft(userId, today), answers, correct, diagnosed: diag.results.length > 0 };
}
