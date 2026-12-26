# Ufuqly

Ufuqly plans funded study for students in Pakistan around the day their board result comes out.

Boards publish at very different times. In 2026 Karachi's first Class 12 results came on 31 July and Punjab's nine boards on 23 September. A scholarship that closes in between is open to one student and closed to the other. Ufuqly estimates the student's own result date, then sorts scholarships by it.

Live: https://ufuqly.vercel.app

Made for Cosmo Hacks 2026.

## What it does

| Page | What a student gets |
|---|---|
| `/` | The idea in one picture: pick two boards and see which one's 2026 result came in time for five Saudi scholarships that closed on 6 October |
| `/start` | A chat that asks for board, group, class, marks, budget and countries |
| `/plan` | The expected result date with how sure we are, and three lanes: apply now, after your result, next cycle. Each scholarship has a to-do list worked back from its deadline, with ticks that are saved. "Show all" opens a category on its own page. A calendar file with only what the student chooses, WhatsApp sharing, email reminders that follow the same choices, and a "what if my result is late?" switch |
| `/example` | A finished plan for a made-up student, with the real scholarships and dates: no sign-in, and nothing is saved |
| `/compete` | Contests and hackathons that fit the student's class, age, group and fields first, and the NSTC route to the olympiads |
| `/check` | Paste a scholarship message and see warning signs, our own record of the programme and what the web says |
| `/us` | What a US college would really cost, with costs from GradBuddy |
| `/settings` | Turn reminders off, sign out of Google, or delete everything |

Staff review new records at `/admin`, behind an emailed sign-in link and a role check.

## Rules the code keeps

- Code decides what happens next in the chat and which facts are kept, and it checks every reply before it is shown.
- A link, date, amount or programme name in a chat reply must come from our records.
- The scam check's verdict comes from fixed rules in the code. Phone numbers, CNIC numbers and email addresses are removed from pasted text before it is sent anywhere.
- Students plan without signing in. An email address is stored only for reminders, or when a student saves the plan to their Google account to open it on another device.
- The weekly pipeline never publishes. What it finds waits in a queue for a person to approve.

## Built with

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase (Postgres with row-level security), Zod, GSAP, Lenis, Brevo for email, Tavily for web search, Firecrawl for the pipeline, Vitest and Playwright. Hosted on Vercel.

```
src/app         pages and API routes
src/core        the rules: result date, lanes, matcher, chat, scam check (plain TypeScript, unit tested)
src/components  screens and the chat window
src/lib         Supabase, email and other services
src/messages    every word on the screens
supabase        database migrations
scripts         the weekly pipeline and data loading
e2e             browser tests
docs            design notes and GradBuddy notes
```

## Run it

You need Node.js 20.9 or newer, a Supabase project and a Gemini API key.

```bash
npm install
cp .env.example .env.local   # then fill it in; each value says where to find it
npx supabase link            # choose your project
npx supabase db push         # creates the tables
npm run dev                  # http://localhost:3000
```

The scholarship, competition and source lists are private and not in this repository, so a new database starts empty. Add records at `/admin`.

The server reads records through database functions that ask for `SERVER_RECORDS_KEY`. Save the key's SHA-256 hash once, in the Supabase SQL editor:

```sql
insert into private.server_keys (name, key_hash) values ('records', sha256(convert_to('<your key>', 'UTF8')));
```

## Check it

```bash
npm run typecheck
npm run lint
npm test           # unit tests
npm run test:e2e   # browser tests, in your own Chrome, on port 3100
```

`E2E_URL=https://your-site npm run test:e2e` runs the browser tests against a deployed site.

## The weekly pipeline

`.github/workflows/pipeline.yml` runs every Monday at 08:00 Pakistan time. It reads the official pages on our list, skips the ones that haven't changed, and puts new or changed programmes in the review queue. To try it without saving anything:

```bash
npx tsx --env-file=.env.local scripts/pipeline/run.mts --dry-run
```

After that it searches the boards' sites and trusted newsrooms for announced result dates (`scripts/pipeline/board-dates.mts`). A date counts only when the page's own words contain it, and only an admin can make it live.

## AI disclosure

- **Me:** the full ideation, planning, design ideas and collection, the initial setup, the Supabase and Vercel connections and the environment variables were all done by me.
- **Claude Code:** the full code build of the web app has 10 phases. 3 were done using Claude Opus 5.5, 6 using Claude Opus 5.6 and 1 using Claude Sonnet 5.6.
- The web app uses a Gemini API key.
