# GradBuddy Plan API: the field names we use

Checked in phase 0 (22 Dec 2026) against the live spec, `https://plan.gradbuddy.io/openapi.yaml`
(`info.version` 1.0.0; byte-for-byte the same as the copy checked on 4 Dec), and against two live
calls (below). **Result: every field named in `UFUQLY_BUILD_NOTES.md` section 1 exists under that
name, and the notes need no change.** New details the notes don't mention are marked *(new)*.

## Request: `POST https://plan.gradbuddy.io/v1/plan`

- Headers: `content-type: application/json` and `user-agent: $GRADBUDDY_USER_AGENT`. No API key.
- Top level, `additionalProperties: false`: `person` (required), `fill_defaults` (default `true`),
  `partner` (enum `[collegepossible]` only), `limit_payments_practical`. Anything else is a 400.
- `person` (`PlanPerson`, `unevaluatedProperties: false`):

  | Field | We send | Notes |
  |---|---|---|
  | `college` | the record's `college_unitid` (IPEDS id) | integer or string |
  | `major` | an exact `name` (or `cip_code`) from `GET /v1/colleges/{unit_id}/majors` | a loose name is a 400 |
  | `state` | two letters; see "Open decisions" | required, never assumed |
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

## Open decisions (from the notes, for phase 5; please confirm)

- `state`: suggested default `CA`, or `NY` when the college is in CA (a Pakistani student pays
  out-of-state tuition, so never the college's own state).
- `major`: map the student's field of interest onto that college's majors list, with a fallback
  major from the same list when nothing matches.
- `family_income`: send a fixed `0`. The live check shows it doesn't change the result while
  `scholarships` is sent, and it's never stored or put in the link.
