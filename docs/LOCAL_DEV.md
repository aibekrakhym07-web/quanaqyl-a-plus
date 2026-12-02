# Local development

```
COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm install --frozen-lockfile
corepack pnpm run build          # creates dist/server/wrangler.json used below
# apply every migration in drizzle/ once, in order, to the local database:
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_auth.sql
corepack pnpm run dev            # http://localhost:5173
```

Local test account (localhost database only, never used in production):
- email: student1@quanaqyl.test
- password: LocalTest-2026
- grade: 7 (switched to 9 during testing)

Second local test account (registered through the form on 09.11.2026 to test the new-student path):
- email: student7@quanaqyl.test
- password: Grade7-dbcf5fa9
- grade: 7

Admins: set `ADMIN_EMAILS` (comma-separated) in the Worker environment; matching emails get the admin role at registration.

## Deploy to Cloudflare

Live: https://aplus.quanaqyl.workers.dev (worker `aplus`) (D1 `quanaqyl-db`; no R2: profile photos are shrunk in the browser and kept in D1, table `photos`).

```
CF_DEPLOY=1 corepack pnpm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js deploy --config dist/server/wrangler.json
```

A new migration: `wrangler d1 execute DB --remote --config dist/server/wrangler.json --file drizzle/000X_....sql` (after the CF_DEPLOY build).
Tasks: `node scripts/import-tasks.mjs content/tasks-7.csv --remote` (after the CF_DEPLOY build).
A plain `pnpm run build` switches dist/server/wrangler.json back to the local placeholders.
