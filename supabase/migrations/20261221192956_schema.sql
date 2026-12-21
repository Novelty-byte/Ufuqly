-- Ufuqly schema: the 8 tables of the plan doc plus source_pages, with the fields added in
-- UFUQLY_BUILD_NOTES.md section 1 ("Fields the plan doc's data model is missing", pipeline,
-- "Deadline varies", shared plan links). RLS and grants are in the next migration.
-- "group" is a reserved word in SQL, so the FSc group column is `student_group` everywhere.

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- One profile per (anonymous) user. Written by the chat server routes with the user's own session.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  board text,
  student_group text check (student_group in ('pre_medical', 'pre_engineering', 'ics', 'commerce', 'humanities', 'general_science')),
  stage text check (stage in ('class_11', 'class_12', 'finished', 'bachelors')),
  marks_basis text check (marks_basis in ('matric', 'part1', 'final', 'grades', 'cgpa')),
  marks_pct numeric(5, 2) check (marks_pct between 0 and 100),
  cgpa numeric(3, 2) check (cgpa between 0 and 4),
  is_pakistani boolean not null default true,
  birth_year smallint check (birth_year between 1980 and 2020),
  expected_result_month date check (expected_result_month = date_trunc('month', expected_result_month)::date),
  budget_pkr integer check (budget_pkr >= 0),
  countries text[] not null default '{}',
  fields text[] not null default '{}',
  tests jsonb not null default '{}'::jsonb,
  lang text not null default 'en',
  email_opt_in boolean not null default false,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- an email is stored only with reminder opt-in
  constraint profiles_email_needs_opt_in check (email is null or email_opt_in),
  constraint profiles_cgpa_only_bachelors check (cgpa is null or stage = 'bachelors')
);

create table public.scholarships (
  id uuid primary key default gen_random_uuid(),
  match_key text not null,
  name text not null,
  provider text not null,
  country text not null,
  level text not null check (level in ('bachelors', 'masters', 'both')),
  -- { tuition, stipend, housing, flights, insurance, app_fee }: 'yes' | 'partly' | 'no' | 'not_stated'
  coverage jsonb not null default '{}'::jsonb,
  deadline date,
  deadline_varies boolean not null default false,
  deadline_source_url text,
  result_rule text not null check (
    result_rule in ('part1_ok', 'provisional_ok', 'final_required')
    or result_rule ~ '^upload_by:\d{4}-\d{2}-\d{2}$'
  ),
  min_pct numeric(5, 2) check (min_pct between 0 and 100),
  age_max smallint check (age_max > 0),
  groups_allowed text,
  fields_of_study text,
  tests_needed text,
  official_url text not null check (official_url ~ '^https?://'),
  apply_url text check (apply_url ~ '^https?://'),
  college_unitid text, -- IPEDS id, US records only
  free_to_apply boolean, -- null = not stated
  last_checked date not null,
  checked_by text,
  verified boolean not null default false,
  needs_recheck boolean not null default false,
  is_sample boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scholarships_match_key_key unique (match_key),
  -- a deadline is set unless each university sets its own (then it is null)
  constraint scholarships_deadline_or_varies check (deadline_varies = (deadline is null)),
  -- placeholders carry is_sample and the word SAMPLE in the name, and nothing else does
  constraint scholarships_sample_named check (is_sample = (position('SAMPLE' in name) > 0))
);

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  match_key text not null,
  name text not null,
  tier text not null check (tier in ('S', 'A', 'B', 'C')),
  subject text,
  run_by text,
  country text not null,
  mode text not null check (mode in ('online', 'in_person', 'both')),
  -- { classes: text, max_age: int | null }
  eligibility jsonb not null default '{}'::jsonb,
  open_date date,
  deadline date not null,
  contest_dates text,
  entry_fee text,
  leads_to text,
  official_url text not null check (official_url ~ '^https?://'),
  date_source_url text,
  last_checked date not null,
  checked_by text,
  verified boolean not null default false,
  is_sample boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint competitions_match_key_key unique (match_key),
  constraint competitions_sample_named check (is_sample = (position('SAMPLE' in name) > 0))
);

-- Past exam-end and result dates per board, exam and year. The main row has student_group 'all';
-- a group row exists only where that group's result came out on a different day.
create table public.board_result_history (
  id bigint generated always as identity primary key,
  board text not null,
  region text,
  exam text not null check (exam in ('hssc_part1', 'hssc_part2', 'al_may_june', 'al_oct_nov', 'al_january')),
  year smallint not null check (year between 2000 and 2100),
  student_group text not null default 'all' check (student_group in ('all', 'pre_medical', 'pre_engineering', 'ics', 'commerce', 'humanities', 'general_science')),
  status text not null check (status in ('result_out', 'date_announced', 'not_announced', 'couldnt_find')),
  exam_end date,
  exam_end_source_url text,
  result_date date,
  result_source_url text,
  notes text,
  constraint board_result_history_one_row unique (board, exam, year, student_group)
);

-- One saved plan per student.
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  generated_at timestamptz not null default now(),
  items jsonb not null default '[]'::jsonb,
  result_estimate jsonb,
  confidence text check (confidence in ('high', 'medium', 'low')),
  -- unguessable token for the shared plan link (two random v4 UUIDs, about 244 random bits)
  share_token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
);

create table public.reminders (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  item_kind text not null check (item_kind in ('scholarship', 'competition')),
  item_id uuid not null,
  send_on date not null,
  sent boolean not null default false,
  constraint reminders_once unique (profile_id, item_kind, item_id, send_on)
);
create index reminders_due on public.reminders (send_on) where not sent;

create table public.gradbuddy_cache (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  college_unitid text not null,
  request_hash text not null,
  response jsonb not null,
  fetched_at timestamptz not null default now(),
  constraint gradbuddy_cache_one_per_request unique (profile_id, request_hash)
);

-- Written by the weekly pipeline; read and decided by admins.
create table public.review_queue (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('scholarship', 'competition')),
  change_type text not null check (change_type in ('new', 'changed', 'possible_duplicate')),
  raw_markdown text,
  extracted_json jsonb not null,
  source_url text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'skipped')),
  reviewer text,
  reject_reason text,
  match_key text not null,
  content_hash text not null,
  live_record_id uuid, -- the live record it changes, or the one it may duplicate
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint review_queue_link_when_not_new check (change_type = 'new' or live_record_id is not null),
  constraint review_queue_reject_reason check (status <> 'rejected' or reject_reason is not null)
);
-- no pile-up: at most one pending row per record
create unique index review_queue_one_pending on public.review_queue (kind, match_key) where status = 'pending';

-- The pipeline's change check: each source page's last hash.
create table public.source_pages (
  id bigint generated always as identity primary key,
  url text not null unique,
  content_hash text,
  last_fetched timestamptz,
  last_changed timestamptz
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger scholarships_updated_at before update on public.scholarships
  for each row execute function public.set_updated_at();
create trigger competitions_updated_at before update on public.competitions
  for each row execute function public.set_updated_at();
create trigger review_queue_updated_at before update on public.review_queue
  for each row execute function public.set_updated_at();
