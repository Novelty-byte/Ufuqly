# Ufuqly

Ufuqly plans funded study for students in Pakistan around the day their board result comes out.

Boards publish at very different times. In 2026 Karachi's first Class 12 results came on 31 July and Punjab's nine boards on 23 September. A scholarship that closes in between is open to one student and closed to the other. Ufuqly estimates the student's own result date, then sorts scholarships by it.

Live: https://www.ufuqly.xyz

Made for Cosmo Hacks 2026.

## What it does

| Page | What a student gets |
|---|---|
| `/` | The idea in one picture: pick two boards and see which one's 2026 result came in time for five Saudi scholarships that closed on 6 October |
| `/start` | A chat that asks for board, group, class, marks, budget and countries |
| `/plan` | The expected result date with how sure we are, and three lanes: apply now, after your result, next cycle. Each scholarship has a to-do list worked back from its deadline, with ticks that are saved. "Show all" opens a category on its own page. A calendar file with only what the student chooses, WhatsApp sharing, email reminders that follow the same choices, and a "what if my result is late?" switch |
| `/example` | A finished plan for a made-up student, with the real scholarships and dates: no sign-in, and nothing is saved |
| `/saved` | The scholarships and contests a student saved, as a timetable of the dates ahead, a PDF and one calendar file |
| `/compete` | Contests and hackathons that fit the student's class, age, group and fields first, and the NSTC route to the olympiads |
| `/check` | Paste a scholarship message and see warning signs, our own record of the programme and what the web says |
| `/us` | What the US colleges on our list cost a year, for visitors and for students who chose the US. Each college's page shows the gap for every year, ways to close it and first-year pay, worked out by GradBuddy |
| `/settings` | Turn reminders off, sign out of Google, or delete everything |

Staff review new records at `/admin`, behind an emailed sign-in link and a role check.

## How it works

One Next.js project holds the pages, the server code and the rules. The rules in `src/core` are plain TypeScript and never touch the network or the database, so the site, the weekly job and the tests all run the same code.

```mermaid
flowchart TB
  student["<b>Student's browser</b><br/>pages in English or Roman Urdu,<br/>the chat window"]
  subgraph server["Next.js on Vercel"]
    app["<b>src/app</b><br/>pages and API routes"]
    core["<b>src/core</b><br/>the rules"]
    lib["<b>src/lib</b><br/>calls to other services"]
    app --> core
    app --> lib
  end
  db[("<b>Supabase Postgres</b><br/>checked records,<br/>profiles and plans")]
  student <--> app
  lib <--> db
  lib --> gemini["<b>Gemini</b><br/>reads and words messages"]
  lib --> gradbuddy["<b>GradBuddy</b><br/>US college costs"]
  lib --> tavily["<b>Tavily</b><br/>web search for the scam check"]
  lib --> brevo["<b>Brevo</b><br/>reminder emails"]
  subgraph weekly["Every Monday, on GitHub Actions"]
    pages["<b>Firecrawl</b><br/>reads official pages"] --> copy["<b>Gemini</b><br/>copies the facts"] --> checks["<b>src/core</b><br/>checks them"]
  end
  checks --> queue["<b>Review queue</b><br/>nothing is live yet"]
  queue --> admin["<b>/admin</b><br/>a person approves"]
  admin --> db
```

### One chat message

Gemini reads what a student types and words the reply. Our code does everything in between, and checks both.

```mermaid
sequenceDiagram
  participant S as Student
  participant U as Our code
  participant G as Gemini
  participant D as Database
  S->>U: "FBISE, 85%. IELTS kab dun?"
  U->>G: Read this into a form
  G-->>U: Board, marks, and a question about IELTS
  U->>U: Check every fact, pick the next question
  U->>D: Look up at most 3 records for the question
  D-->>U: Records with official links
  U->>G: Word a reply from these facts only
  G-->>U: A reply
  U->>U: Check every link, date, amount and name in it
  U-->>S: The reply and the next question
```

A tapped button skips Gemini. When Gemini is slow, a second model is asked beside it and the first answer counts. If both are late, or the reply fails the check, the student sees one of our own sentences from `src/messages`.

### From answers to a plan

1. **When will the result come out?** (`src/core/result-clock.ts`) An announced date is used as it is. Otherwise we take the day halfway between two guesses: the end of this year's exams plus the days the board needed last year, and last year's result date. The plan says how sure we are: high, medium or low. Tested on 26 results from 2026 that the rule didn't get to see, it was within a week for 21 of them and 10 days off on average.
2. **Which scholarships fit?** (`src/core/matcher.ts`) Level, the countries the student chose, age, subject group and minimum marks decide what is left out. The rest is scored out of 100: 25 for being in a chosen country, which they all are, then what it pays (35), marks (20) and field of study (20). A plan holds the best 40, and at least 5 of those places are kept for rounds that have closed.
3. **Which lane?** (`src/core/lanes.ts`) It depends on the result each scholarship asks for:

| It asks for | Lane |
|---|---|
| First-year marks, or a provisional result | Apply now, if the final result and its attested papers can be ready by the end of September, when most students leave Pakistan. Otherwise next cycle |
| The final result, uploaded by a set day | Apply now, if the result should be out at least 14 days before that day. Otherwise next cycle |
| The final result | After your result, if it comes before the deadline. Otherwise next cycle |
| Anything, once its deadline has passed | Next cycle |

A scholarship that lets students arrive later has its own date for the final result, and that date is used instead of September.

A plan saves which scholarships were picked, but not their lanes. Those are worked out again at every visit, from today's date and the records as they are now.

## Rules the code keeps

- Code decides what happens next in the chat and which facts are kept, and it checks every reply before it is shown.
- A link, date, amount or programme name in a chat reply must come from our records.
- The scam check's verdict comes from fixed rules in the code. Phone numbers, CNIC numbers and email addresses are removed from pasted text before it is sent anywhere.
- Students plan without signing in. An email address is stored only for reminders, or when a student saves the plan to their Google account to open it on another device.
- The weekly pipeline never publishes. What it finds waits in a queue for a person to approve.

## The repository

Three files explain most of the app: `src/core/result-clock.ts` (the date), `src/core/lanes.ts` (the lane) and `src/core/chat/turn.ts` (one chat message from start to end).

```
src/
  app/
    [lang]/page.tsx         the landing page
    [lang]/(student)/       a folder for each page: start, plan, example, saved, compete, check, us, settings
    admin/                  the review queue, records, board dates and spot-check
    api/                    chat/turn, ingest-profile, build-plan, check, competitions, gradbuddy, cron/reminders
  core/                     the rules
    result-clock.ts         the expected result date, and how sure we are
    matcher.ts              which scholarships fit, and in what order
    lanes.ts                apply now, after your result, or next cycle
    last-round.ts           whether a round that closed was in reach for a board
    todo.ts, ics.ts, reminders.ts
                            the steps, calendar file and emails worked back from a deadline
    compete.ts              which contests come first for a student
    gradbuddy.ts            what we send to GradBuddy, and what we keep of its answer
    pipeline.ts, board-dates.ts
                            what the weekly job may keep of a page
    chat/                   turn.ts runs a message, flow.ts picks the question, facts.ts and
                            reply-check.ts check what Gemini returns, cases/ has 100 recorded messages
    check/                  the scam check: rules.ts finds the signs, verdict.ts decides
    admin/                  the forms of /admin, and who may open it
  lib/                      calls to other services, and what a page loads: supabase, chat, plan,
                            check, gradbuddy, saved, google, reminders, email.ts, gemini.ts
  components/               the screens. landing has the 3D book, the two boards and the scroll
                            story, flight the page transition
  messages/                 every word on the screens: en.ts, ur-roman.ts
  proxy.ts                  keeps the student's session fresh, and /admin closed to everyone else
supabase/migrations/        the tables, who may read them, and the functions the server calls
scripts/
  pipeline/                 the weekly job
  chat/                     records Gemini's answers for the chat tests
  seed/                     turns our private sheets into the first records
e2e/                        browser tests
docs/                       design notes, and the GradBuddy fields we use
```

Each rule has its tests beside it, as `<name>.test.ts`. Pages are built once in each language, and a `lang` cookie picks one (`next.config.ts`), so an address is the same in both.

## The database

| Table | What it holds | Who can read it |
|---|---|---|
| `scholarships`, `competitions` | The records, each with its official page and the day it was last checked | Only the server, through functions that ask for a key |
| `board_result_history` | The exam and result dates of 32 boards since 2023 | Everyone |
| `profiles`, `plans`, `saved_items`, `reminders`, `gradbuddy_cache` | A student's own answers, plan and choices | That student |
| `moved_plans` | The old address of a plan that a student saved to a Google account, so old links still open it | That student |
| `gradbuddy_lists` | GradBuddy's colleges, and the costs every visitor sees | Only the server |
| `source_pages`, `review_queue`, `board_date_finds`, `admin_log` | The weekly job's pages and finds, and every change an admin made | Only admins and the weekly job |

Row-level security is on for every table. A student gets an account without a name, email or password, so the database can keep each plan private without a sign-up.

## Built with

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase (Postgres with row-level security), Zod, GSAP, Lenis, Brevo for email, Tavily for web search, Firecrawl for the pipeline, Vitest and Playwright. Hosted on Vercel.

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
npm test           # more than 600 unit tests
npm run test:e2e   # about 100 browser tests, in your own Chrome, on port 3100
```

`E2E_URL=https://your-site npm run test:e2e` runs the browser tests against a deployed site.

## The weekly pipeline

`.github/workflows/pipeline.yml` runs every Monday at 08:00 Pakistan time. It reads the official pages on our list, skips the ones that haven't changed, and puts new or changed programmes in the review queue. To try it without saving anything:

```bash
npx tsx --env-file=.env.local scripts/pipeline/run.mts --dry-run
```

After that it searches the boards' sites and trusted newsrooms for announced result dates (`scripts/pipeline/board-dates.mts`). A date counts only when the page's own words contain it, and only an admin can make it live.

## Known limits

- Result dates are estimates. Until the boards announce their 2027 exams, they show low confidence.
- A scholarship is left out when its official page doesn't say which result it needs, because it couldn't be put in a lane.
- The CGPA of a Master's applicant isn't compared with a scholarship's minimum marks, because universities use different scales.
- US costs are GradBuddy's estimates before any aid.
- The scam check can miss a scam, so it never calls a post safe.

## Credits

- **Costs and pay in the US:** the [GradBuddy](https://gradbuddy.io) Plan API.
- **Photos:** Unsplash, by Jacek Dylag, Nathaniel Sison, Julio Lopez, freestocks, algoleague, Keming Tan, Mille Sanders and Daniyar Orazov.
- **3D models in the scroll story:** CC0 models from Poly Haven by Yann Kervran, Kuutti Siitonen, Ethan Place, PierreB3D, Serhii Khromov, James Ray Cock and Rico Cilliers, and Blender's CC0 base mesh. The book, the rooms, the airport and the plane were made for Ufuqly in Blender.
- **Fonts:** Funnel Display, Funnel Sans and DM Mono, under the SIL Open Font License.

## AI disclosure

- **Me:** the full ideation, planning, design ideas and collection, the initial setup, the Supabase and Vercel connections and the environment variables were all done by me.
- **Claude Code:** the full code build of the web app has 10 phases. 3 were done using Claude Opus 5.5, 6 using Claude Opus 5.6 and 1 using Claude Sonnet 5.6.
- The web app uses a Gemini API key.
