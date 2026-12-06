# QuanAQYL A+

A physics learning website built by team QuantumNISinobi for the National Founder Cup 2026 in Shymkent, Kazakhstan.

QuanAQYL A+ is designed for students in grades 7-12 following the Nazarbayev Intellectual Schools (NIS) curriculum. It uses diagnostic quizzes to identify the types of problems a student finds difficult, then provides short daily practice sessions focused on those areas.

Questions are available in Russian and Kazakh. The interface also supports English. The repository currently contains 282 questions across grades 7-9.

## Demo

- [Open the demo](https://aplus.quanaqyl.workers.dev).
- Registration is open: create an account, select your grade, complete a diagnostic quiz, and start your first practice session.

## Features

1. Diagnostic quizzes by NIS curriculum section: students work from grade 7 up to their selected grade, with one question for each problem type in a section. An incorrect answer removes a heart and adds a similar question.
2. Daily practice sessions of 12, 17, or 20 questions, focused on problem types where the student has made mistakes. Students start with three hearts. After a mistake, a video costs one heart and a worked solution costs two. Help is free at zero hearts, and correct answers restore hearts.
3. Session review: after a diagnostic quiz or daily session, students can review every question, their answer, the correct answer, and the worked solution. Correct answers are not sent to the browser while a question is being solved.
4. Kyōmei rewards and streaks: the first completed daily session earns 100 Kyōmei. Days are counted in Astana time. At night, coins from students who missed a day are shared among students who completed a session, up to 100 per student. A streak counts consecutive days with completed sessions.
5. Streak freezes: students receive five freezes per month and can schedule them for today or up to 14 days ahead. A frozen day preserves the streak and appears in the progress calendar.
6. An in-app Kyōmei shop with Japanese sweets, stationery, and electronics. Prices are illustrative, using 1 Kyōmei = 1 KZT. Purchased items appear in the student's profile collection.
7. A Pomodoro timer that starts with the first question, pauses when the student leaves the questions, and resumes in the next session.
8. Student profiles with a name, school, goals, and photo. Photos are resized to 256 x 256 pixels in the browser and stored in the database.
9. A mentor dashboard for viewing student progress, streaks, and freezes; applying a freeze for a student; and importing questions from CSV.

## Question bank

The CSV files in `content/` contain 282 questions:

- Grade 7: 181 questions covering all nine sections.
- Grade 8: 50 questions covering sections 8.1B and 8.3A.
- Grade 9: 51 questions covering sections 9.2A and 9.3B.

The bank includes Cambridge IGCSE Physics 0625 questions sourced through physicsandmathstutor.com, variants with different numerical values, and original questions. Learning objective codes follow NIS curriculum plans. Numerical answers were checked with a script during content preparation.

## Technology

- TypeScript, React, and Next.js APIs through vinext on Vite.
- Cloudflare Workers for hosting and Cloudflare D1 (SQLite) for the database. Database migrations are in `drizzle/`.
- Email and password authentication using PBKDF2-SHA256, with sessions stored in D1.
- Tailwind CSS, Radix UI, and lucide-react for the interface.
- No paid external APIs.

## Local development

The project manifest requires Node.js 22.13.0 or later and pins pnpm through its `packageManager` field. Corepack must be available for the commands below.

These commands use Bash syntax, for example in Git Bash on Windows:

```bash
git clone https://github.com/aibekrakhym07-web/quanaqyl-a-plus.git
cd quanaqyl-a-plus

# Optional: configure local mentor email addresses.
cp .env.example .dev.vars

COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm install --frozen-lockfile

# Build the app and generate dist/server/wrangler.json.
corepack pnpm run build

# Apply all migrations to the local database in filename order.
for f in drizzle/0*.sql; do
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file "$f"
done

# Import the question bank into the local database.
for f in content/*.csv; do
  node scripts/import-tasks.mjs "$f"
done

# Start the development server at http://localhost:5173.
corepack pnpm run dev
```

See [local development and Cloudflare deployment notes](docs/LOCAL_DEV.md) for more details.

## Environment configuration

The `.env.example` template lists the configuration variable without real values:

- `ADMIN_EMAILS`: a comma-separated list of mentor email addresses. Matching accounts receive the mentor role.

For local development, Cloudflare reads variables from `.dev.vars`. For the deployed site, set them in the Worker environment. Files containing real values, including `.env` and `.dev.vars`, are excluded by `.gitignore`.

## Project structure

- `app/`: pages, styles, and API routes for authentication, diagnostics, daily sessions, the shop, profiles, photos, and mentor tools.
- `components/`: the NIS curriculum view (`nis-program.tsx`), application shell and pages (`learning-app.tsx`), shop, mentor interface, theory library, and Pomodoro timer.
- `lib/`: product rules (`rules.ts`), curriculum (`program.ts`), diagnostic and practice sessions (`runs.ts`, `hearts.ts`), Kyōmei, streaks and freezes (`kyomei.ts`), and authentication (`auth.ts`).
- `content/`: question CSV files with 15 columns: `grade, section, topic_ru, topic_kk, objective, kind, stem_ru, stem_kk, answer, tolerance, unit, solution_ru, solution_kk, video_url, source`.
- `drizzle/`: D1 database migrations.
- `public/assets/`: images for the shop and theory pages.
- `scripts/`: build, development, and question import scripts.
- `docs/`: local development and deployment notes.

This project is based on the open-source [QuanAQUL platform](https://github.com/aibekrakhym07-web/quanaqul). This version was reworked for the NIS curriculum and deployed separately with its own database.

## Team

- Zhansultan Karatay - full-stack developer (AI-assisted): website, database, diagnostic and practice-session logic, Kyōmei, shop, and deployment.
- Aibek Rakhym - Flow & Prototype Lead (AI Product Creator): learning flow and three-heart system design; creator of the original QuanAQUL platform; market analysis, financial model development, and pitch preparation; presented the platform to the jury in the live demo.
- Yeraly Ali - tester: website testing.

## Current limitations

- The Kazakh question text was written by a non-native speaker and needs proofreading.
- Questions for grades 10-12 and some sections of grades 8-9 are not available yet. Theory for grades 7-8 is marked as coming soon.
- Video links for the questions have not been selected yet.
- Email-based password reset is not implemented.
