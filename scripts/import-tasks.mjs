// Import tasks from a CSV (or a Google Sheet exported as CSV) into the D1 database.
//   node scripts/import-tasks.mjs content/tasks-7.csv            -> local database
//   node scripts/import-tasks.mjs content/tasks-7.csv --remote   -> deployed database
// Checks required fields and prints errors by row; nothing is written if any row is invalid.
// Re-importing the same row updates it (id = hash of section + kind + Russian text).
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const COLUMNS = ['grade', 'section', 'topic_ru', 'topic_kk', 'objective', 'kind', 'stem_ru', 'stem_kk', 'answer', 'tolerance', 'unit', 'solution_ru', 'solution_kk', 'video_url', 'source'];
const REQUIRED = ['grade', 'section', 'topic_ru', 'topic_kk', 'kind', 'stem_ru', 'stem_kk', 'answer', 'source'];

export function parseCsv(text) {
  const rows = []; let row = [], field = '', quoted = false;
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

export function validate(rows) {
  const [header, ...data] = rows, errors = [], tasks = [];
  const missing = COLUMNS.filter(c => !header.includes(c));
  if (missing.length) return { errors: [`header: missing columns ${missing.join(', ')}`], tasks };
  data.forEach((values, i) => {
    const line = i + 2, r = Object.fromEntries(header.map((h, j) => [h, (values[j] ?? '').trim()]));
    const bad = REQUIRED.filter(c => !r[c]);
    if (bad.length) errors.push(`row ${line}: empty ${bad.join(', ')}`);
    if (!/^(7|8|9|10|11|12)$/.test(r.grade)) errors.push(`row ${line}: grade must be 7-12`);
    if (!/^(7|8|9|10|11|12)\.\d[A-D]$/.test(r.section) || !r.section.startsWith(r.grade + '.')) errors.push(`row ${line}: section "${r.section}" does not match grade ${r.grade}`);
    const answer = Number(r.answer.replace(',', '.'));
    if (!Number.isFinite(answer)) errors.push(`row ${line}: answer "${r.answer}" is not a number`);
    const tolerance = r.tolerance ? Number(r.tolerance.replace(',', '.')) : 0.01;
    if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 0.2) errors.push(`row ${line}: tolerance must be 0-0.2`);
    if (r.video_url && !/^https:\/\//.test(r.video_url)) errors.push(`row ${line}: video_url must start with https://`);
    const id = createHash('sha256').update(`${r.section}|${r.kind}|${r.stem_ru}`).digest('hex').slice(0, 16);
    tasks.push({ ...r, id, grade: Number(r.grade), answer, tolerance });
  });
  return { errors, tasks };
}

const sql = v => typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const file = process.argv[2], remote = process.argv.includes('--remote');
  if (!file) { console.error('usage: node scripts/import-tasks.mjs <file.csv> [--remote]'); process.exit(2); }
  const { errors, tasks } = validate(parseCsv(readFileSync(file, 'utf8')));
  if (errors.length) { console.error(`${errors.length} error(s), nothing imported:\n` + errors.join('\n')); process.exit(1); }
  const now = Date.now();
  const statements = tasks.map(t => `INSERT INTO tasks (id,grade,section,topic_ru,topic_kk,objective,kind,stem_ru,stem_kk,answer,tolerance,unit,solution_ru,solution_kk,video_url,source,created_at) VALUES (${[t.id, t.grade, t.section, t.topic_ru, t.topic_kk, t.objective, t.kind, t.stem_ru, t.stem_kk, t.answer, t.tolerance, t.unit, t.solution_ru, t.solution_kk, t.video_url, t.source, now].map(sql).join(',')}) ON CONFLICT(id) DO UPDATE SET grade=excluded.grade,section=excluded.section,topic_ru=excluded.topic_ru,topic_kk=excluded.topic_kk,objective=excluded.objective,kind=excluded.kind,stem_kk=excluded.stem_kk,answer=excluded.answer,tolerance=excluded.tolerance,unit=excluded.unit,solution_ru=excluded.solution_ru,solution_kk=excluded.solution_kk,video_url=excluded.video_url,source=excluded.source;`);
  const dir = mkdtempSync(path.join(tmpdir(), 'tasks-')), out = path.join(dir, 'import.sql');
  writeFileSync(out, statements.join('\n'));
  const root = fileURLToPath(new URL('../', import.meta.url));
  const args = ['--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'DB', '--file', out, '--yes',
    ...(remote ? ['--remote', '--config', 'dist/server/wrangler.json'] : ['--local', '--config', 'dist/server/wrangler.json', '--persist-to', '.wrangler/state'])];
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  rmSync(dir, { recursive: true, force: true });
  if (result.status === 0) console.log(`imported ${tasks.length} task(s) into the ${remote ? 'remote' : 'local'} database`);
  process.exit(result.status ?? 1);
}
