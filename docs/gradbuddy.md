# GradBuddy Plan API: the field names we use

Checked in phase 0 (22 Dec 2026) against the live spec, `https://plan.gradbuddy.io/openapi.yaml`
(`info.version` 1.0.0; byte-for-byte the same as the copy checked on 4 Dec), and against two live
calls (below). **Result: every field named in `UFUQLY_BUILD_NOTES.md` section 1 exists under that
name, and the notes need no change.** New details the notes don't mention are marked *(new)*.

## Request: `POST https://plan.gradbuddy.io/v1/plan`

- Headers: `content-type: application/json` and `user-agent: $GRADBUDDY_USER_AGENT`. No API key.
- Top level, `additionalProperties: false`: `person` (required), `fill_defaults` (default `true`),
  `partner` (our app's name; see "Decisions"), `limit_payments_practical`. Any other field is a 400.
- `person` (`PlanPerson`, `unevaluatedProperties: false`):

  | Field | We send | Notes |
  |---|---|---|
  | `college` | the record's `college_unitid` (IPEDS id) | integer or string |
  | `major` | an exact `name` (or `cip_code`) from `GET /v1/colleges/{unit_id}/majors` | a loose name is a 400 |
  | `state` | two letters; see "Decisions" | required, never assumed |
  | `degree_type` *(new)* | `bachelors`, or `masters` for the Master's path (phase 7) | must be in the college's `degrees`; default is the first one. `masters` uses graduate loan rules |
  | `family_income` | a fixed value (see below) | required while `fill_defaults` is true; only feeds the grant estimate |
  | `show_federal_loans` | `false` | |
  | `subsidized_loan_eligible` | `false` | |
  | `show_private_loans` | `false` | |
  | `scholarships` | `[{ name, amount, is_recurring }]`, at least `[]` | replaces the US grant estimate; at most 20 rows |
  | `student_employment_contribution` | `3000` only for the "If you work on campus" button (extra 3) | dollars per year |
  | `housing` *(new, optional)* | left out | enum `on_campus`, `off_campus_with_family`, `off_campus_not_with_family` |

- Never send: `borrower_level` (400), `starting_income`, `income_appreciation`, `tuition_override`
  (doesn't exist; the field is `tuition`), `partner` while `GRADBUDDY_PARTNER_ID` is empty.

## Response (`PlanAnswer`): what we read

Top-level keys seen live: `version, engine, person, context, defaults, payment_limit, outcome,
result, minimum, lowest_fixed_payment, headline, model, explanation, link, solver`.

- **`explanation`** (show this; not `outcome.unfunded_amount`, which may be `null`):
  - `kind`: `plan` | `no-loans` | `no-plan`
  - `title`, `lead` (always show both), `details: string[]`, `reason` (`no-plan` only)
  - `gap` (`no-plan` only): `gap.kind` = `years` → `total`, `years: [{ year, amount }]` (year counts
    from 1); `gap.kind` = `monthly` → `budget`, `need`, `gap`
  - `fixes` (`no-plan` only): `[{ key, title, body, amount? }]`, `key` in `earn | private | school |
    major`. Drop `key === "private"` (seen live again today, with private loans off).
- **Cost breakdown for extra 2** (from `person`, dollars per year): `person.tuition`,
  `person.room_and_board`, `person.other_expenses`, aid sent = `person.scholarships[]`, plus
  `person.parent_contribution` and `person.student_employment_contribution`.
  `defaults.costs` *(new)* has the same three costs plus `total`, `housing` and `growth_rate`.
- **First-year pay for extra 2:** from the majors list entry for the major sent: `pay.amount` and
  `pay.basis.source` (`school_major`, `school_major_modeled`, `school_equivalent_major`,
  `national_major`, `school_all_majors`, `default`). `at_school: true` means this college reports
  pay for the major. Label it "at <college>" when `source` starts with `school_`, otherwise
  "nationally". The national list is `GET /v1/majors?degree_type=…`. The plan's own figure is
  `defaults.salary` (`amount`, `major`, `cip_code`, `basis`).
- **`link.url`** (always present; signed, 1–5 KB, keep every parameter) and `link.note` (one
  ready-to-show sentence). `link.partner` is `null` without a partner.
- `defaults.filled` *(new)*: the list of estimated `person` fields, if we want to mark estimates.

## Lookups (cache for a day; send `If-None-Match`, a 304 means unchanged)

- `GET /v1/colleges?state=XX` → `[{ unit_id, name, short_name, alias, city, state, sector,
  degrees, default_housing }]`
- `GET /v1/colleges/{unit_id}` → the same plus `housings` and `majors` keyed by degree
- `GET /v1/colleges/{unit_id}/majors?degree_type=…` → `{ college: { unit_id, name }, degree_type,
  majors: [{ cip_code, name, at_school, pay: { amount, basis } }] }`
- `GET /v1/majors?degree_type=…` → national majors with national pay
- `GET /health` → `{ ok, data, lists, signed, link_origin, version, … }`; plan calls return 503 until
  `data` is `ready`

## Errors

| Status | `reason` | What we do |
|---|---|---|
| 400 | | `error`, `field`, `closest` (valid values). A bug on our side: log it, show the fallback card |
| 413 | | body over 256 KiB (can't happen at our size) |
| 429 | | wait `Retry-After` |
| 429 | `too_many_timeouts` *(new)* | wait `Retry-After`; our plans are simple (no private loans), so this should not happen |
| 503 | `solver_timeout` | don't retry the same plan; show the fallback card |
| 503 | `overloaded` *(new)* | retry once after `Retry-After` |
| 503 | (no reason) | data loading after a restart; retry in a minute |
| 500 | `solver_failed` *(new)* | GradBuddy's bug; fallback card |

## Live check, 22 Dec 2026

Two calls, `college: 174066` (the spec's own example college), `major: "Economics"`,
`degree_type: bachelors`, `state: "CA"`, all loans off, `scholarships: []`, with `family_income`
`0` and then `150000`:
- Both 200. `explanation.kind: no-plan`, `gap.kind: years`, four `{ year, amount }` rows and `total`;
  fix keys `earn, private, school`; `person.tuition / room_and_board / other_expenses` filled;
  `defaults.salary.basis.source: school_major`; `link.url` present.
- **The two answers are identical** (only `defaults.filled` differs). So once `scholarships` is
  sent, `family_income` has no effect on the result.

## Decisions (phase 5, 22 Dec 2026)

The project owner confirmed `state`, `major`, `family_income` and `partner`; the other two were made
while building.

- **`state`:** `CA`, or `NY` when the college is in CA. A Pakistani student pays out-of-state
  tuition, so never the college's own state.
- **`major`:** the first of the student's fields that the college reports (`at_school: true`),
  matched by CIP code; otherwise a broad major from the same list (liberal arts, economics, then
  biology). The page says when it used a fallback. Medicine is sent as biology and law as legal
  studies, because both are graduate degrees in the US. Code: `matchMajor` in `src/core/gradbuddy.ts`.
- **`family_income`:** a fixed `0`. It doesn't change the result while `scholarships` is sent.
- **`scholarships`:** `[]`. No US record gives an amount in dollars, so the gap is before any aid,
  and the card says so.
- **`parent_contribution`:** left out (the API's default is 0). The student's budget is in rupees and
  we have no exchange rate to use.
- **`partner`:** the value of `GRADBUDDY_PARTNER_ID`, left out while it is missing, empty or blank.
  On 22 Dec 2026 the spec allows any name of up to 40 letters, numbers, dashes and underscores, and
  ignores any other value; it is never an error. (The copy checked in phase 0 allowed only
  `collegepossible`.) It tells GradBuddy who is calling. Our name shows on the plan page only once
  they register it (hello@gradbuddy.io).
- **`link.url`** opens on `uat.gradbuddy.io`. That is GradBuddy's documented address for plan links
  (https://uat.gradbuddy.io/developers); API calls go to `plan.gradbuddy.io`.

## How we call it

- One lookup, `GET /v1/colleges/{unit_id}`, gives the college's state and its majors with their pay,
  so `/majors` isn't called. It is kept in `gradbuddy_lists` for a day, then asked for with
  `If-None-Match`; a 304 keeps it for another day.
- Answers are kept per student in `gradbuddy_cache` for 7 days. The key is a hash of the college, the
  fields, the campus job and the partner id, so a changed field asks again.
- Since 27 December the US pages are open to everyone. A visitor without a plan gets every college for one
  example subject, computer science. Those answers are the same for all visitors, so they are shared: kept in
  `gradbuddy_lists` under `open/<key>` for 7 days. Only the colleges in our own records are ever asked about
  (`src/lib/gradbuddy/open.ts`), two at a time and for at most 25 seconds together, so a crowd of visitors
  or a slow answer can't turn into many calls or a stuck page.
- If GradBuddy fails, an older saved answer is shown; with none, the page says it isn't answering.
- `explanation.lead` is shown word for word, and it can mention a private loan. The page adds that a
  US private loan usually needs a US cosigner. The `private` fix is always dropped.
- The tests run on real answers recorded on 22 Dec 2026 in `src/core/gradbuddy/recorded/`. Our own
  requests have all loans off and got a `years` gap; the `monthly` answer was recorded with loans on.
