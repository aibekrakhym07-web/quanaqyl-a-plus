// Task CSV import for the admin page (same format and checks as scripts/import-tasks.mjs).
import { database } from './server';

const COLUMNS = ['grade', 'section', 'topic_ru', 'topic_kk', 'objective', 'kind', 'stem_ru', 'stem_kk', 'answer', 'tolerance', 'unit', 'solution_ru', 'solution_kk', 'video_url', 'source'];
const REQUIRED = ['grade', 'section', 'topic_ru', 'topic_kk', 'kind', 'stem_ru', 'stem_kk', 'answer', 'source'];
export const IMPORT_MAX_ROWS = 2000;

export function parseCsv(text: string) {
  const rows: string[][] = []; let row: string[] = [], field = '', quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim()));
}

async function taskId(section: string, kind: string, stem: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${section}|${kind}|${stem}`)));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

type Row = Record<string, string>;
export async function validateCsv(text: string) {
  const rows = parseCsv(text);
  if (!rows.length) return { errors: ['empty file'], tasks: [] };
  const [header, ...data] = rows, errors: string[] = [], tasks: { r: Row; id: string; gradeN: number; answerN: number; toleranceN: number }[] = [];
  const missing = COLUMNS.filter(c => !header.includes(c));
  if (missing.length) return { errors: [`header: missing columns ${missing.join(', ')}`], tasks };
  if (data.length > IMPORT_MAX_ROWS) return { errors: [`too many rows (max ${IMPORT_MAX_ROWS})`], tasks };
  for (const [i, values] of data.entries()) {
    const line = i + 2, r: Row = Object.fromEntries(header.map((h, j) => [h, (values[j] ?? '').trim()]));
    const bad = REQUIRED.filter(c => !r[c]);
    if (bad.length) errors.push(`row ${line}: empty ${bad.join(', ')}`);
    if (!/^(7|8|9|10|11|12)$/.test(r.grade)) errors.push(`row ${line}: grade must be 7-12`);
    if (!/^(7|8|9|10|11|12)\.\d[A-D]$/.test(r.section) || !r.section.startsWith(r.grade + '.')) errors.push(`row ${line}: section "${r.section}" does not match grade ${r.grade}`);
    const answer = Number(r.answer.replace(',', '.'));
    if (!Number.isFinite(answer)) errors.push(`row ${line}: answer "${r.answer}" is not a number`);
    const tolerance = r.tolerance ? Number(r.tolerance.replace(',', '.')) : 0.01;
    if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 0.2) errors.push(`row ${line}: tolerance must be 0-0.2`);
    if (r.video_url && !/^https:\/\//.test(r.video_url)) errors.push(`row ${line}: video_url must start with https://`);
    tasks.push({ r, id: await taskId(r.section, r.kind, r.stem_ru), gradeN: Number(r.grade), answerN: answer, toleranceN: tolerance });
  }
  return { errors, tasks };
}

/** Validate and upsert. Nothing is written when any row is invalid. */
export async function importCsv(text: string) {
  const { errors, tasks } = await validateCsv(text);
  if (errors.length) return { imported: 0, errors };
  const db = database(), now = Date.now();
  const statements = tasks.map(t => db.prepare(`INSERT INTO tasks (id,grade,section,topic_ru,topic_kk,objective,kind,stem_ru,stem_kk,answer,tolerance,unit,solution_ru,solution_kk,video_url,source,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET grade=excluded.grade,section=excluded.section,topic_ru=excluded.topic_ru,topic_kk=excluded.topic_kk,
    objective=excluded.objective,kind=excluded.kind,stem_kk=excluded.stem_kk,answer=excluded.answer,tolerance=excluded.tolerance,unit=excluded.unit,solution_ru=excluded.solution_ru,
    solution_kk=excluded.solution_kk,video_url=excluded.video_url,source=excluded.source`)
    .bind(t.id, t.gradeN, t.r.section, t.r.topic_ru, t.r.topic_kk, t.r.objective, t.r.kind, t.r.stem_ru, t.r.stem_kk, t.answerN, t.toleranceN, t.r.unit, t.r.solution_ru, t.r.solution_kk, t.r.video_url, t.r.source, now));
  for (let i = 0; i < statements.length; i += 100) await db.batch(statements.slice(i, i + 100));
  return { imported: tasks.length, errors: [] };
}
