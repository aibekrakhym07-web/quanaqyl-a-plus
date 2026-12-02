// Server side of NIS diagnostics and daily blocks: tasks, runs, answers. Never import from client code.
import { ApiError, database } from './server';
import { parseAnswer } from './catalog-base';
import { sectionByCode } from './program';
import { blockRewardStatement } from './kyomei';
import { applyAnswer, finished, newState, openHelp, type HelpKind, type RunState, type RunTasks } from './hearts';
import { BLOCK_MAX_TOPICS, BLOCK_MIN, BLOCK_REWARD, BLOCK_SIZES, MASTERY_ACCURACY, MASTERY_WINDOW, WEAK_KIND_MISTAKES } from './rules';

export type TaskRow = {
  id: string; grade: number; section: string; topic_ru: string; topic_kk: string; objective: string; kind: string;
  stem_ru: string; stem_kk: string; answer: number; tolerance: number; unit: string;
  solution_ru: string; solution_kk: string; video_url: string; source: string;
};
type RunRow = { id: string; user_id: string; type: 'diagnostic' | 'block'; section: string; status: string; state: string; initial_count: number; total_count: number; correct_count: number; answer_count: number; started_at: number; finished_at: number | null };

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export async function tasksWhere(sql: string, ...binds: unknown[]) {
  return (await database().prepare(`SELECT * FROM tasks WHERE ${sql}`).bind(...binds).all<TaskRow>()).results;
}

/** Task as the browser may see it: no answer, tolerance, solution or video link. */
export function publicTask(t: TaskRow) {
  return { id: t.id, section: t.section, kind: t.kind, objective: t.objective, topic: { ru: t.topic_ru, kk: t.topic_kk, en: t.topic_ru }, stem: { ru: t.stem_ru, kk: t.stem_kk, en: t.stem_ru }, unit: t.unit, hasVideo: Boolean(t.video_url) };
}

export function isCorrect(value: string, t: TaskRow) {
  const n = parseAnswer(value);
  return n !== null && Math.abs(n - t.answer) <= Math.max(Math.abs(t.answer) * (t.tolerance || 0.01), 1e-20);
}

/** A task of the same kind after a mistake: one not yet in the run (shown or planned), so a block shows no task twice.
 *  When every task of the kind is already in the run, a repeat cannot be avoided: take the one shown longest ago,
 *  else the planned one furthest ahead - never the task just answered or the one planned next (no task twice in a row),
 *  unless the kind leaves no other choice. */
function similarPicker(pool: TaskRow[]) {
  return (kind: string, run: RunTasks) => {
    const same = pool.filter(t => t.kind === kind);
    const fresh = same.filter(t => !run.inRun.includes(t.id));
    if (fresh.length) return shuffle(fresh)[0].id;
    const notNear = same.filter(t => !run.avoid.includes(t.id));
    const others = notNear.length ? notNear : same.filter(t => t.id !== run.current);
    if (!others.length) return run.current;
    const shown = others.filter(t => run.shown.includes(t.id)).sort((a, b) => run.shown.indexOf(a.id) - run.shown.indexOf(b.id));
    if (shown.length) return shown[0].id;
    return others.sort((a, b) => run.inRun.lastIndexOf(b.id) - run.inRun.lastIndexOf(a.id))[0].id;
  };
}

async function loadRun(userId: string, runId: string) {
  const row = await database().prepare('SELECT * FROM runs WHERE id=? AND user_id=?').bind(runId, userId).first<RunRow>();
  if (!row) throw new ApiError('run_not_found', 404);
  return row;
}

async function runView(row: RunRow) {
  const state = JSON.parse(row.state) as RunState;
  const ids = [...new Set([state.dots[state.pos]?.taskId, state.review?.taskId].filter(Boolean) as string[])];
  const tasks = ids.length ? await tasksWhere(`id IN (${ids.map(() => '?').join(',')})`, ...ids) : [];
  const byId = new Map(tasks.map(t => [t.id, t]));
  const current = state.dots[state.pos] ? byId.get(state.dots[state.pos].taskId) : undefined;
  const reviewTask = state.review ? byId.get(state.review.taskId) : undefined;
  return {
    id: row.id, type: row.type, section: row.section, status: row.status,
    hearts: state.hearts, dots: state.dots.map(d => d.result), pos: state.pos,
    initialCount: row.initial_count, totalCount: state.dots.length, correct: row.correct_count, answers: row.answer_count,
    startedAt: row.started_at, finishedAt: row.finished_at,
    task: current ? publicTask(current) : null,
    review: state.review && reviewTask ? {
      task: publicTask(reviewTask), free: state.review.free,
      video: state.review.video ? reviewTask.video_url || null : undefined,
      solution: state.review.solution ? { ru: reviewTask.solution_ru, kk: reviewTask.solution_kk, en: reviewTask.solution_ru } : undefined,
      expected: state.review.solution ? Number(reviewTask.answer.toPrecision(5)) : undefined,
      hasVideo: Boolean(reviewTask.video_url),
    } : null,
    weakKinds: Object.entries(state.kindMistakes).filter(([, n]) => n >= WEAK_KIND_MISTAKES).map(([k]) => k),
  };
}
export type RunView = Awaited<ReturnType<typeof runView>>;

export async function programStatus(userId: string, grade: number) {
  const db = database();
  const counts = (await db.prepare('SELECT section, COUNT(*) AS n, COUNT(DISTINCT kind) AS kinds FROM tasks GROUP BY section').all<{ section: string; n: number; kinds: number }>()).results;
  const diags = (await db.prepare("SELECT section, MAX(CASE WHEN status='done' THEN ROUND(100.0*correct_count/MAX(answer_count,1)) END) AS percent, MAX(CASE WHEN status='active' THEN id END) AS active FROM runs WHERE user_id=? AND type='diagnostic' GROUP BY section").bind(userId).all<{ section: string; percent: number | null; active: string | null }>()).results;
  const block = await db.prepare("SELECT id FROM runs WHERE user_id=? AND type='block' AND status='active' LIMIT 1").bind(userId).first<{ id: string }>();
  const byDiag = new Map(diags.map(d => [d.section, d]));
  const sections = counts.filter(c => sectionByCode.get(c.section) && sectionByCode.get(c.section)!.grade <= Math.max(grade, 7)).map(c => ({
    code: c.section, tasks: c.n, kinds: c.kinds, percent: byDiag.get(c.section)?.percent ?? null, activeRun: byDiag.get(c.section)?.active ?? null,
  }));
  return { sections, activeBlock: block?.id ?? null, blockSizes: BLOCK_SIZES, blockMin: BLOCK_MIN, canStartBlock: sections.some(s => s.percent !== null) };
}

export async function startDiagnostic(userId: string, section: string, grade: number) {
  const meta = sectionByCode.get(section);
  if (!meta || meta.grade > Math.max(grade, 7)) throw new ApiError('invalid_input');
  const db = database();
  const active = await db.prepare("SELECT * FROM runs WHERE user_id=? AND type='diagnostic' AND section=? AND status='active'").bind(userId, section).first<RunRow>();
  if (active) return runView(active);
  const pool = await tasksWhere('section=?', section);
  if (!pool.length) throw new ApiError('no_tasks', 409);
  // One task per kind (learning objective) of the section.
  const kinds = [...new Set(pool.map(t => t.kind))];
  const dots = kinds.map(k => ({ taskId: shuffle(pool.filter(t => t.kind === k))[0].id, kind: k, result: 'pending' as const }));
  return createRun(userId, 'diagnostic', section, dots);
}

async function createRun(userId: string, type: 'diagnostic' | 'block', section: string, dots: RunState['dots']) {
  const state = newState(dots), id = crypto.randomUUID(), now = Date.now();
  await database().prepare('INSERT INTO runs (id,user_id,type,section,status,state,initial_count,total_count,started_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id, userId, type, section, 'active', JSON.stringify(state), dots.length, dots.length, now).run();
  return runView((await database().prepare('SELECT * FROM runs WHERE id=?').bind(id).first<RunRow>())!);
}

/** Kinds the student still gets wrong: weak in a finished diagnostic and not yet mastered since. */
async function weakKinds(userId: string) {
  const db = database();
  const done = (await db.prepare("SELECT state FROM runs WHERE user_id=? AND type='diagnostic' AND status='done'").bind(userId).all<{ state: string }>()).results;
  const weak = new Set<string>();
  for (const r of done) for (const [k, n] of Object.entries((JSON.parse(r.state) as RunState).kindMistakes)) if (n >= WEAK_KIND_MISTAKES) weak.add(k);
  const recent = (await db.prepare('SELECT kind, correct FROM run_answers WHERE user_id=? ORDER BY created_at DESC LIMIT 2000').bind(userId).all<{ kind: string; correct: number }>()).results;
  const window = new Map<string, number[]>();
  for (const a of recent) { const w = window.get(a.kind) ?? []; if (w.length < MASTERY_WINDOW) w.push(a.correct); window.set(a.kind, w); }
  // Rule: a kind stays in blocks until its last MASTERY_WINDOW answers are at least MASTERY_ACCURACY correct.
  for (const [k, w] of window) {
    const acc = w.reduce((n, v) => n + v, 0) / w.length;
    if (w.length >= MASTERY_WINDOW && acc >= MASTERY_ACCURACY) weak.delete(k);
    else if (w.length >= 3 && acc < MASTERY_ACCURACY) weak.add(k);
  }
  return weak;
}

export async function startBlock(userId: string, size: number) {
  if (!Number.isInteger(size) || size < BLOCK_MIN || size > 60) throw new ApiError('invalid_input');
  const db = database();
  const active = await db.prepare("SELECT * FROM runs WHERE user_id=? AND type='block' AND status='active' LIMIT 1").bind(userId).first<RunRow>();
  if (active) return runView(active);
  const doneSections = (await db.prepare("SELECT DISTINCT section FROM runs WHERE user_id=? AND type='diagnostic' AND status='done'").bind(userId).all<{ section: string }>()).results.map(r => r.section);
  if (!doneSections.length) throw new ApiError('need_diagnostic', 409);
  const pool = await tasksWhere(`section IN (${doneSections.map(() => '?').join(',')})`, ...doneSections);
  const weak = await weakKinds(userId);
  let kinds = [...new Set(pool.filter(t => weak.has(t.kind)).map(t => t.kind))];
  if (!kinds.length) kinds = [...new Set(pool.map(t => t.kind))]; // nothing weak: revision of everything passed
  // 2-3 weak sections per block (or one large one).
  const sectionsOrder = [...new Set(kinds.map(k => pool.find(t => t.kind === k)!.section))].slice(0, BLOCK_MAX_TOPICS);
  kinds = kinds.filter(k => sectionsOrder.includes(pool.find(t => t.kind === k)!.section));
  // Prefer tasks the student has not seen in diagnostics.
  const seen = new Set((await db.prepare("SELECT a.task_id FROM run_answers a JOIN runs r ON r.id=a.run_id WHERE a.user_id=? AND r.type='diagnostic'").bind(userId).all<{ task_id: string }>()).results.map(r => r.task_id));
  const dots: RunState['dots'] = [], used = new Set<string>();
  // Fill round-robin by kind without repeating a task: weak kinds first, then the other kinds
  // of the same sections, then any passed section. Repeats only when the whole pool is used up.
  const sameSections = [...new Set(pool.filter(t => sectionsOrder.includes(t.section)).map(t => t.kind))].filter(k => !kinds.includes(k));
  const restKinds = [...new Set(pool.map(t => t.kind))].filter(k => !kinds.includes(k) && !sameSections.includes(k));
  for (const group of [kinds, sameSections, restKinds]) {
    for (let i = 0, idle = 0; dots.length < size && group.length && idle < group.length; i++) {
      const kind = group[i % group.length];
      const options = pool.filter(t => t.kind === kind && !used.has(t.id));
      const pick = shuffle(options.filter(t => !seen.has(t.id)))[0] ?? shuffle(options)[0];
      if (!pick) { idle++; continue; }
      idle = 0;
      used.add(pick.id);
      dots.push({ taskId: pick.id, kind, result: 'pending' });
    }
  }
  for (let i = 0; dots.length < size; i++) {
    const kind = kinds[i % kinds.length];
    dots.push({ taskId: shuffle(pool.filter(t => t.kind === kind))[0].id, kind, result: 'pending' });
  }
  return createRun(userId, 'block', sectionsOrder.join(','), shuffle(dots));
}

export async function currentRun(userId: string, runId?: string) {
  const row = runId ? await loadRun(userId, runId)
    : await database().prepare("SELECT * FROM runs WHERE user_id=? AND type='block' AND status='active' LIMIT 1").bind(userId).first<RunRow>();
  return row ? runView(row) : null;
}

export async function answerRun(userId: string, runId: string, value: unknown) {
  if (typeof value !== 'string' || parseAnswer(value) === null) throw new ApiError('enterAll');
  const row = await loadRun(userId, runId);
  if (row.status !== 'active') throw new ApiError('run_finished', 409);
  const state = JSON.parse(row.state) as RunState;
  const dot = state.dots[state.pos];
  const [task] = await tasksWhere('id=?', dot.taskId);
  const pool = await tasksWhere('kind=?', dot.kind);
  const correct = isCorrect(value, task);
  const next = applyAnswer(state, correct, similarPicker(pool));
  const done = finished(next), now = Date.now();
  const db = database();
  const paysReward = done && row.type === 'block';
  let results: D1Result[];
  try {
    results = await db.batch([
      db.prepare('INSERT INTO run_answers (run_id,seq,user_id,task_id,section,kind,value,correct,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(runId, row.answer_count, userId, task.id, task.section, task.kind, value.trim(), correct ? 1 : 0, now),
      db.prepare('UPDATE runs SET state=?, total_count=?, correct_count=correct_count+?, answer_count=answer_count+1, status=?, finished_at=? WHERE id=? AND answer_count=?')
        .bind(JSON.stringify(next), next.dots.length, correct ? 1 : 0, done ? 'done' : 'active', done ? now : null, runId, row.answer_count),
      ...(paysReward ? [blockRewardStatement(db, userId, now)] : []),
    ]);
  } catch (e) {
    // The same task was answered at the same moment (another tab, a double send): that answer counts.
    if (String(e).includes('UNIQUE') || String(e).includes('constraint')) throw new ApiError('run_changed', 409);
    throw e;
  }
  const reward = paysReward && results[2]?.meta.changes ? BLOCK_REWARD : 0;
  return { correct, reward, run: await runView((await loadRun(userId, runId))) };
}

export async function revealHelp(userId: string, runId: string, what: unknown) {
  if (what !== 'video' && what !== 'solution') throw new ApiError('invalid_input');
  const row = await loadRun(userId, runId);
  const next = openHelp(JSON.parse(row.state) as RunState, what as HelpKind);
  if (!next) throw new ApiError('not_enough_hearts', 409);
  const saved = await database().prepare('UPDATE runs SET state=? WHERE id=? AND answer_count=?').bind(JSON.stringify(next), runId, row.answer_count).run();
  if (!saved.meta.changes) throw new ApiError('run_changed', 409); // an answer came in meanwhile
  return runView({ ...row, state: JSON.stringify(next) });
}

/** A finished block, answer by answer: what the student typed, the right answer and the solution.
 *  Only for finished blocks, so answers never reach the browser while the block is running. */
export async function blockReview(userId: string, runId: string) {
  const row = await loadRun(userId, runId);
  if (row.status !== 'done') throw new ApiError('run_not_finished', 409);
  const answers = (await database().prepare('SELECT a.seq, a.value, a.correct, t.* FROM run_answers a JOIN tasks t ON t.id = a.task_id WHERE a.run_id=? AND a.user_id=? ORDER BY a.seq')
    .bind(runId, userId).all<TaskRow & { seq: number; value: string; correct: number }>()).results;
  return {
    id: row.id, section: row.section, startedAt: row.started_at, finishedAt: row.finished_at, correct: row.correct_count, answers: row.answer_count,
    items: answers.map(a => ({
      seq: a.seq, task: publicTask(a), value: a.value, correct: Boolean(a.correct), expected: Number(a.answer.toPrecision(5)),
      solution: { ru: a.solution_ru, kk: a.solution_kk, en: a.solution_ru }, video: a.video_url || null,
    })),
  };
}

export async function runHistory(userId: string) {
  const rows = (await database().prepare('SELECT id,type,section,status,initial_count,total_count,correct_count,answer_count,started_at,finished_at FROM runs WHERE user_id=? ORDER BY started_at DESC LIMIT 100').bind(userId).all<Omit<RunRow, 'state' | 'user_id'>>()).results;
  const total = (await database().prepare("SELECT COUNT(*) AS n FROM runs WHERE user_id=? AND type='block'").bind(userId).first<{ n: number }>())?.n ?? 0;
  const blocks = rows.filter(r => r.type === 'block'); // newest first, so block i is number total - i
  return rows.map(r => ({ ...r, number: r.type === 'block' ? total - blocks.findIndex(b => b.id === r.id) : null, percent: r.answer_count ? Math.round(100 * r.correct_count / r.answer_count) : null }));
}
