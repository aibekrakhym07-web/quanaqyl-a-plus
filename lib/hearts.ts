// Hearts and mistakes state machine (prompt 2, item 4). Pure functions: no database, easy to test.
import {
  HEARTS_START, HEARTS_MAX, EXTRA_TASK_PER_MISTAKE, THIRD_MISTAKE_ADDS_TASK, FREE_HELP_AT_ZERO_HEARTS,
  RECOVER_FIRST_CORRECT, RECOVER_SECOND_CORRECT, VIDEO_COST, SOLUTION_COST,
} from './rules';

export type Dot = { taskId: string; kind: string; result: 'pending' | 'right' | 'wrong' };
export type Review = { taskId: string; free: boolean; video: boolean; solution: boolean };
export type RunState = {
  dots: Dot[];
  pos: number;                      // index of the dot being solved
  hearts: number;
  recover: 0 | 1;                   // 1 = the next correct answer returns RECOVER_SECOND_CORRECT hearts
  kindMistakes: Record<string, number>;
  used: string[];                   // task ids already shown in this run
  review: Review | null;            // the task just answered wrong: help can be opened for it
};

export function newState(dots: Dot[]): RunState {
  return { dots, pos: 0, hearts: HEARTS_START, recover: 0, kindMistakes: {}, used: dots.slice(0, 1).map(d => d.taskId), review: null };
}

export const finished = (s: RunState) => s.pos >= s.dots.length;

/** Apply one answer to the current dot. pickSimilar returns another task id of the same kind. */
/** What the similar-task picker knows about the run: every task in it (run order), the tasks shown so far,
 *  the task just answered and the tasks the new one would stand next to. */
export type RunTasks = { inRun: string[]; shown: string[]; current: string; avoid: string[] };

export function applyAnswer(s: RunState, correct: boolean, pickSimilar: (kind: string, run: RunTasks) => string): RunState {
  const next: RunState = structuredClone(s);
  const dot = next.dots[next.pos];
  next.review = null;
  if (correct) {
    dot.result = 'right';
    if (next.hearts === 0) { next.hearts = Math.min(HEARTS_MAX, RECOVER_FIRST_CORRECT); next.recover = 1; }
    else if (next.recover === 1) { next.hearts = Math.min(HEARTS_MAX, next.hearts + RECOVER_SECOND_CORRECT); next.recover = 0; }
  } else {
    dot.result = 'wrong';
    next.kindMistakes[dot.kind] = (next.kindMistakes[dot.kind] ?? 0) + 1;
    let addTask = true;
    if (next.hearts > 0) {
      next.hearts -= 1;
      if (next.hearts === 0) addTask = THIRD_MISTAKE_ADDS_TASK;
    }
    next.recover = 0;
    if (addTask) {
      const extra: Dot[] = [];
      for (let i = 0; i < EXTRA_TASK_PER_MISTAKE; i++) {
        const id = pickSimilar(dot.kind, {
          inRun: [...next.dots.map(d => d.taskId), ...extra.map(e => e.taskId)],
          shown: next.dots.slice(0, next.pos + 1).map(d => d.taskId),
          current: dot.taskId,
          // neighbours of the new task: the task just answered, extras added before it, the task planned next
          avoid: [dot.taskId, ...extra.map(e => e.taskId), next.dots[next.pos + 1]?.taskId].filter((v): v is string => Boolean(v)),
        });
        extra.push({ taskId: id, kind: dot.kind, result: 'pending' });
      }
      next.dots.splice(next.pos + 1, 0, ...extra);
    }
    next.review = { taskId: dot.taskId, free: FREE_HELP_AT_ZERO_HEARTS && next.hearts === 0, video: false, solution: false };
  }
  next.pos += 1;
  if (!finished(next)) next.used.push(next.dots[next.pos].taskId);
  return next;
}

export type HelpKind = 'video' | 'solution';
export const helpCost = (what: HelpKind) => (what === 'video' ? VIDEO_COST : SOLUTION_COST);

/** Open help for the task under review. Returns null when it cannot be paid. */
export function openHelp(s: RunState, what: HelpKind): RunState | null {
  if (!s.review) return null;
  if (s.review[what]) return s;
  const next: RunState = structuredClone(s);
  const review = next.review!;
  if (!review.free) {
    const cost = helpCost(what);
    if (next.hearts < cost) return null;
    next.hearts -= cost;
  }
  review[what] = true;
  return next;
}
