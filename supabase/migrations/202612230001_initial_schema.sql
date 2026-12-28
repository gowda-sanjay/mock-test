create extension if not exists "pgcrypto";

create type public.user_role as enum ('super_admin', 'student');
create type public.test_status as enum ('draft', 'published', 'scheduled', 'active', 'completed', 'archived');
create type public.approval_status as enum ('pending', 'approved', 'rejected');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'student',
  full_name text not null,
  contact_number text,
  email text not null unique,
  college_id uuid,
  qualification text,
  department text,
  semester text,
  cgpa numeric(3,2),
  address text,
  gender text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.colleges (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  address text,
  contact_email text,
  contact_phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add constraint profiles_college_fk foreign key (college_id) references public.colleges(id);

create table public.access_codes (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete restrict,
  code text not null unique,
  expires_at timestamptz,
  max_registrations integer,
  registration_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  question_text text not null,
  category text not null,
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  marks numeric(7,2) not null default 1,
  negative_marks numeric(7,2) not null default 0,
  explanation text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  option_text text not null,
  is_correct boolean not null default false,
  option_order integer not null,
  unique(question_id, option_order)
);

create table public.tests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category text,
  test_type text not null check (test_type in ('instant','scheduled')),
  status public.test_status not null default 'draft',
  duration_minutes integer not null check (duration_minutes > 0),
  start_at timestamptz,
  end_at timestamptz,
  negative_marking boolean not null default false,
  random_question_order boolean not null default false,
  random_option_order boolean not null default false,
  max_attempts integer not null default 1,
  instructions text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.test_questions (
  test_id uuid not null references public.tests(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  question_order integer not null,
  primary key (test_id, question_id)
);

create table public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  expires_at timestamptz not null,
  attempt_number integer not null default 1,
  submitted boolean not null default false,
  unique(test_id, student_id, attempt_number)
);

create table public.student_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  selected_option_id uuid references public.question_options(id) on delete restrict,
  marked_for_review boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(attempt_id, question_id)
);

create table public.results (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.test_attempts(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  test_id uuid not null references public.tests(id) on delete restrict,
  total_questions integer not null,
  correct_answers integer not null,
  incorrect_answers integer not null,
  unanswered_questions integer not null,
  total_marks numeric(10,2) not null,
  percentage numeric(5,2) not null,
  time_taken_seconds integer,
  approval_status public.approval_status not null default 'pending',
  administrative_notes text,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.result_publications (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null unique references public.results(id) on delete cascade,
  published_by uuid not null references public.profiles(id),
  published_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index profiles_college_idx on public.profiles(college_id);
create index questions_category_idx on public.questions(category);
create index test_attempts_student_idx on public.test_attempts(student_id);
create index results_student_idx on public.results(student_id);
create index results_status_idx on public.results(approval_status);

alter table public.profiles enable row level security;
alter table public.colleges enable row level security;
alter table public.access_codes enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.tests enable row level security;
alter table public.test_questions enable row level security;
alter table public.test_attempts enable row level security;
alter table public.student_answers enable row level security;
alter table public.results enable row level security;
alter table public.result_publications enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin'
  );
$$;

create policy "profiles read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_super_admin());

create policy "profiles update own profile" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

revoke update on public.profiles from authenticated;
grant update (
  full_name,
  contact_number,
  qualification,
  department,
  semester,
  cgpa,
  address,
  gender,
  updated_at
) on public.profiles to authenticated;

create policy "admins manage colleges" on public.colleges
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "admins manage access codes" on public.access_codes
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "admins manage questions" on public.questions
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "admins manage options" on public.question_options
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "students read active published tests" on public.tests
  for select using (
    status in ('published', 'scheduled', 'active')
  );

create policy "students read questions in open tests" on public.questions
  for select using (
    exists (
      select 1
      from public.test_questions tq
      join public.tests t on t.id = tq.test_id
      where tq.question_id = questions.id
        and t.status in ('published', 'scheduled', 'active')
    )
  );

create policy "admins manage tests" on public.tests
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "students read test questions" on public.test_questions
  for select using (
    exists (
      select 1 from public.tests t
      where t.id = test_id
        and t.status in ('published', 'scheduled', 'active')
    )
  );

create policy "admins manage test questions" on public.test_questions
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "students read own attempts" on public.test_attempts
  for select using (student_id = auth.uid());

create policy "students create own attempts" on public.test_attempts
  for insert with check (student_id = auth.uid());

create policy "students update own open attempts" on public.test_attempts
  for update using (student_id = auth.uid() and submitted = false);

create policy "admins read all attempts" on public.test_attempts
  for select using (public.is_super_admin());

create policy "students manage own answers" on public.student_answers
  for all using (
    exists (
      select 1 from public.test_attempts a
      where a.id = attempt_id
        and a.student_id = auth.uid()
        and a.submitted = false
        and a.expires_at > now()
    )
  ) with check (
    exists (
      select 1 from public.test_attempts a
      where a.id = attempt_id
        and a.student_id = auth.uid()
        and a.submitted = false
        and a.expires_at > now()
    )
  );

create policy "students read published own results" on public.results
  for select using (
    student_id = auth.uid()
    and exists (
      select 1 from public.result_publications p
      where p.result_id = id
    )
  );

create policy "admins manage results" on public.results
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "students read own published result publications" on public.result_publications
  for select using (
    exists (
      select 1 from public.results r
      where r.id = result_id
        and r.student_id = auth.uid()
    )
  );

create policy "admins manage result publications" on public.result_publications
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create policy "admins read audit logs" on public.audit_logs
  for select using (public.is_super_admin());

create policy "admins create audit logs" on public.audit_logs
  for insert with check (public.is_super_admin());

create view public.public_question_options as
select qo.id, qo.question_id, qo.option_text, qo.option_order
from public.question_options qo
where exists (
  select 1
  from public.test_questions tq
  join public.tests t on t.id = tq.test_id
  where tq.question_id = qo.question_id
    and t.status in ('published', 'scheduled', 'active')
);

revoke all on public.public_question_options from anon, authenticated;
grant select on public.public_question_options to authenticated;
