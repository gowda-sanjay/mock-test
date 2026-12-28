alter table public.tests
  add column passing_percentage numeric(5,2) not null default 40
    check (passing_percentage >= 0 and passing_percentage <= 100),
  add column all_colleges boolean not null default true;

alter table public.test_questions
  add column marks numeric(7,2);

update public.test_questions tq
set marks = q.marks
from public.questions q
where q.id = tq.question_id
  and tq.marks is null;

alter table public.test_questions
  alter column marks set not null,
  alter column marks set default 1,
  add constraint test_questions_marks_positive check (marks > 0);

create table public.test_colleges (
  test_id uuid not null references public.tests(id) on delete cascade,
  college_id uuid not null references public.colleges(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (test_id, college_id)
);

create index test_colleges_college_idx on public.test_colleges(college_id);

alter table public.test_colleges enable row level security;

create policy "admins manage test colleges" on public.test_colleges
  for all using (public.is_super_admin()) with check (public.is_super_admin());

create or replace function public.student_can_access_test(p_test_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    join public.tests t on t.id = p_test_id
    where p.id = auth.uid()
      and p.role = 'student'
      and p.is_active
      and (
        t.all_colleges
        or exists (
          select 1
          from public.test_colleges tc
          where tc.test_id = t.id
            and tc.college_id = p.college_id
        )
      )
  );
$$;

revoke all on function public.student_can_access_test(uuid) from public, anon;
grant execute on function public.student_can_access_test(uuid) to authenticated;

drop policy if exists "students read active published tests" on public.tests;
create policy "students read active published tests" on public.tests
  for select using (status in ('published', 'scheduled', 'active'));

drop policy if exists "students read questions in open tests" on public.questions;
create policy "students read questions in open tests" on public.questions
  for select using (
    exists (
      select 1
      from public.test_questions tq
      join public.tests t on t.id = tq.test_id
      where tq.question_id = questions.id
        and t.status in ('published', 'scheduled', 'active')
        and public.student_can_access_test(t.id)
    )
  );

drop policy if exists "students read test questions" on public.test_questions;
create policy "students read test questions" on public.test_questions
  for select using (
    exists (
      select 1
      from public.tests t
      where t.id = test_id
        and t.status in ('published', 'scheduled', 'active')
        and public.student_can_access_test(t.id)
    )
  );

create or replace view public.public_question_options as
select qo.id, qo.question_id, qo.option_text, qo.option_order
from public.question_options qo
where exists (
  select 1
  from public.test_questions tq
  join public.tests t on t.id = tq.test_id
  where tq.question_id = qo.question_id
    and t.status in ('published', 'scheduled', 'active')
    and (
      public.is_super_admin()
      or public.student_can_access_test(t.id)
    )
);

revoke all on public.public_question_options from anon, authenticated;
grant select on public.public_question_options to authenticated;

create or replace function public.validate_test_access_code(
  p_test_id uuid,
  p_code text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_test public.tests%rowtype;
  v_code public.access_codes%rowtype;
  v_college_active boolean;
  v_access_college_id uuid;
  v_now timestamptz := clock_timestamp();
  v_attempt_count integer;
begin
  if auth.uid() is null then
    return 'unauthorized';
  end if;

  select * into v_profile
  from public.profiles
  where id = auth.uid();

  if not found or v_profile.role <> 'student' or not v_profile.is_active then
    return 'unauthorized';
  end if;

  select * into v_test
  from public.tests
  where id = p_test_id;

  if not found
    or v_test.status not in ('published', 'scheduled', 'active')
    or not exists (
      select 1 from public.test_questions tq where tq.test_id = v_test.id
    )
    or (v_test.start_at is not null and v_test.start_at > v_now)
    or (
      v_test.status = 'scheduled'
      and (v_test.start_at is null or v_test.end_at is null)
    )
    or (v_test.end_at is not null and v_test.end_at <= v_now)
  then
    return 'test_unavailable';
  end if;

  if nullif(trim(coalesce(p_code, '')), '') is null then
    return 'invalid_code';
  end if;

  select ac.* into v_code
  from public.access_codes ac
  join public.colleges c on c.id = ac.college_id
  where ac.code = upper(trim(p_code));

  if not found then
    return 'invalid_code';
  end if;

  select c.is_active into v_college_active
  from public.colleges c
  where c.id = v_code.college_id;

  if not v_code.is_active
    or not coalesce(v_college_active, false)
    or (v_code.expires_at is not null and v_code.expires_at <= v_now)
    or (v_profile.college_id is not null and v_profile.college_id <> v_code.college_id)
  then
    return 'invalid_code';
  end if;

  v_access_college_id := coalesce(v_profile.college_id, v_code.college_id);
  if not v_test.all_colleges and not exists (
    select 1
    from public.test_colleges tc
    where tc.test_id = v_test.id
      and tc.college_id = v_access_college_id
  ) then
    return 'test_unavailable';
  end if;

  if exists (
    select 1
    from public.test_attempts a
    where a.test_id = p_test_id
      and a.student_id = auth.uid()
      and not a.submitted
      and a.expires_at > v_now
  ) then
    return 'valid';
  end if;

  if v_code.max_uses is not null and v_code.usage_count >= v_code.max_uses then
    return 'invalid_code';
  end if;

  select count(*) into v_attempt_count
  from public.test_attempts a
  where a.test_id = p_test_id
    and a.student_id = auth.uid();

  if v_attempt_count >= v_test.max_attempts then
    return 'attempts_exhausted';
  end if;

  return 'valid';
end;
$$;

create or replace function public.start_test_with_access_code(
  p_test_id uuid,
  p_code text
)
returns table(outcome text, attempt_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_test public.tests%rowtype;
  v_code public.access_codes%rowtype;
  v_college_active boolean;
  v_access_college_id uuid;
  v_now timestamptz := clock_timestamp();
  v_attempt_count integer;
  v_attempt_id uuid;
begin
  if auth.uid() is null then
    return query select 'unauthorized'::text, null::uuid;
    return;
  end if;

  select * into v_profile
  from public.profiles
  where id = auth.uid()
  for update;

  if not found or v_profile.role <> 'student' or not v_profile.is_active then
    return query select 'unauthorized'::text, null::uuid;
    return;
  end if;

  select * into v_test
  from public.tests
  where id = p_test_id
  for share;

  if not found
    or v_test.status not in ('published', 'scheduled', 'active')
    or not exists (
      select 1 from public.test_questions tq where tq.test_id = v_test.id
    )
    or (v_test.start_at is not null and v_test.start_at > v_now)
    or (
      v_test.status = 'scheduled'
      and (v_test.start_at is null or v_test.end_at is null)
    )
    or (v_test.end_at is not null and v_test.end_at <= v_now)
  then
    return query select 'test_unavailable'::text, null::uuid;
    return;
  end if;

  if nullif(trim(coalesce(p_code, '')), '') is null then
    return query select 'invalid_code'::text, null::uuid;
    return;
  end if;

  select ac.* into v_code
  from public.access_codes ac
  join public.colleges c on c.id = ac.college_id
  where ac.code = upper(trim(p_code))
  for update of ac, c;

  if not found then
    return query select 'invalid_code'::text, null::uuid;
    return;
  end if;

  select c.is_active into v_college_active
  from public.colleges c
  where c.id = v_code.college_id;

  if not v_code.is_active
    or not coalesce(v_college_active, false)
    or (v_code.expires_at is not null and v_code.expires_at <= v_now)
    or (v_profile.college_id is not null and v_profile.college_id <> v_code.college_id)
  then
    return query select 'invalid_code'::text, null::uuid;
    return;
  end if;

  v_access_college_id := coalesce(v_profile.college_id, v_code.college_id);
  if not v_test.all_colleges and not exists (
    select 1
    from public.test_colleges tc
    where tc.test_id = v_test.id
      and tc.college_id = v_access_college_id
  ) then
    return query select 'test_unavailable'::text, null::uuid;
    return;
  end if;

  select a.id into v_attempt_id
  from public.test_attempts a
  where a.test_id = p_test_id
    and a.student_id = auth.uid()
    and not a.submitted
    and a.expires_at > v_now
  order by a.started_at desc
  limit 1;

  if found then
    return query select 'in_progress'::text, v_attempt_id;
    return;
  end if;

  if v_code.max_uses is not null and v_code.usage_count >= v_code.max_uses then
    return query select 'invalid_code'::text, null::uuid;
    return;
  end if;

  select count(*) into v_attempt_count
  from public.test_attempts a
  where a.test_id = p_test_id
    and a.student_id = auth.uid();

  if v_attempt_count >= v_test.max_attempts then
    return query select 'attempts_exhausted'::text, null::uuid;
    return;
  end if;

  if v_profile.college_id is null then
    update public.profiles
    set college_id = v_code.college_id,
        updated_at = v_now
    where id = auth.uid()
      and college_id is null;
  end if;

  update public.access_codes
  set usage_count = usage_count + 1
  where id = v_code.id;

  insert into public.test_attempts (
    test_id,
    student_id,
    access_code_id,
    expires_at,
    attempt_number
  )
  values (
    p_test_id,
    auth.uid(),
    v_code.id,
    least(
      v_now + make_interval(mins => v_test.duration_minutes),
      coalesce(v_test.end_at, 'infinity'::timestamptz)
    ),
    v_attempt_count + 1
  )
  returning id into v_attempt_id;

  return query select 'started'::text, v_attempt_id;
end;
$$;

revoke all on function public.validate_test_access_code(uuid, text) from public, anon;
grant execute on function public.validate_test_access_code(uuid, text) to authenticated;

revoke all on function public.start_test_with_access_code(uuid, text) from public, anon;
grant execute on function public.start_test_with_access_code(uuid, text) to authenticated;

create or replace function public.save_test_management(
  p_test jsonb,
  p_questions jsonb,
  p_college_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_test_id uuid;
  v_existing_status public.test_status;
  v_title text;
  v_description text;
  v_category text;
  v_test_type text;
  v_status_input text;
  v_status public.test_status;
  v_duration integer;
  v_passing_percentage numeric(5,2);
  v_negative_marking boolean;
  v_random_question_order boolean;
  v_random_option_order boolean;
  v_start_at timestamptz;
  v_end_at timestamptz;
  v_max_attempts integer;
  v_instructions text;
  v_all_colleges boolean;
  v_question jsonb;
  v_question_id uuid;
  v_question_order integer;
  v_marks numeric(7,2);
  v_question_count integer;
  v_college_ids uuid[] := coalesce(p_college_ids, array[]::uuid[]);
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can manage tests'
      using errcode = '42501';
  end if;

  if jsonb_typeof(p_test) is distinct from 'object'
    or jsonb_typeof(p_questions) is distinct from 'array'
    or jsonb_array_length(p_questions) > 500
  then
    raise exception 'Test data is invalid'
      using errcode = '22023';
  end if;

  v_title := nullif(trim(p_test ->> 'title'), '');
  v_description := nullif(trim(p_test ->> 'description'), '');
  v_category := nullif(trim(p_test ->> 'category'), '');
  v_test_type := p_test ->> 'test_type';
  v_status_input := p_test ->> 'status';
  v_duration := (p_test ->> 'duration_minutes')::integer;
  v_passing_percentage := (p_test ->> 'passing_percentage')::numeric;
  v_negative_marking := coalesce((p_test ->> 'negative_marking')::boolean, false);
  v_random_question_order := coalesce((p_test ->> 'random_question_order')::boolean, false);
  v_random_option_order := coalesce((p_test ->> 'random_option_order')::boolean, false);
  v_start_at := nullif(p_test ->> 'start_at', '')::timestamptz;
  v_end_at := nullif(p_test ->> 'end_at', '')::timestamptz;
  v_max_attempts := coalesce((p_test ->> 'max_attempts')::integer, 1);
  v_instructions := nullif(trim(p_test ->> 'instructions'), '');
  v_all_colleges := coalesce((p_test ->> 'all_colleges')::boolean, true);
  v_test_id := nullif(p_test ->> 'id', '')::uuid;

  if v_title is null
    or length(v_title) > 200
    or (v_description is not null and length(v_description) > 5000)
    or (v_category is not null and length(v_category) > 120)
    or v_test_type is null
    or v_test_type not in ('instant', 'scheduled')
    or v_status_input is null
    or v_status_input not in ('draft', 'published', 'completed', 'inactive')
    or v_duration is null
    or v_duration not between 1 and 10080
    or v_passing_percentage is null
    or v_passing_percentage not between 0 and 100
    or v_max_attempts is null
    or v_max_attempts not between 1 and 10
    or (v_instructions is not null and length(v_instructions) > 5000)
  then
    raise exception 'Test settings are invalid'
      using errcode = '22023';
  end if;

  v_status := case
    when v_status_input = 'inactive' then 'archived'::public.test_status
    when v_status_input = 'published' and v_test_type = 'scheduled'
      then 'scheduled'::public.test_status
    when v_status_input = 'published' then 'published'::public.test_status
    when v_status_input = 'completed' then 'completed'::public.test_status
    else 'draft'::public.test_status
  end;

  if v_start_at is not null and v_end_at is not null and v_end_at <= v_start_at then
    raise exception 'Test end time must be after its start time'
      using errcode = '22023';
  end if;
  if v_test_type = 'scheduled'
    and v_status in ('published', 'scheduled')
    and (v_start_at is null or v_end_at is null)
  then
    raise exception 'Published scheduled tests require start and end times'
      using errcode = '22023';
  end if;
  if v_status in ('published', 'scheduled')
    and v_end_at is not null
    and v_end_at <= clock_timestamp()
  then
    raise exception 'Published tests must have an end time in the future'
      using errcode = '22023';
  end if;

  if cardinality(v_college_ids) <> (
    select count(distinct assigned.college_id)
    from unnest(v_college_ids) as assigned(college_id)
  ) then
    raise exception 'A college can only be assigned once'
      using errcode = '22023';
  end if;
  if v_all_colleges and cardinality(v_college_ids) > 0 then
    raise exception 'Remove college assignments for an all-colleges test'
      using errcode = '22023';
  end if;
  if not v_all_colleges and (
    cardinality(v_college_ids) = 0
    or exists (
      select 1
      from unnest(v_college_ids) as assigned(college_id)
      where not exists (
        select 1 from public.colleges c
        where c.id = assigned.college_id and c.is_active
      )
    )
  ) then
    raise exception 'Select at least one active college for this test'
      using errcode = '22023';
  end if;

  v_question_count := jsonb_array_length(p_questions);
  if v_status <> 'draft' and v_question_count = 0 then
    raise exception 'Published tests require at least one question'
      using errcode = '22023';
  end if;
  if v_question_count <> (
    select count(distinct (question_value ->> 'question_id')::uuid)
    from jsonb_array_elements(p_questions) as question_row(question_value)
  ) then
    raise exception 'A question can only be assigned once per test'
      using errcode = '22023';
  end if;

  for v_question in
    select question_value
    from jsonb_array_elements(p_questions) with ordinality
      as question_row(question_value, position)
    order by position
  loop
    v_question_id := (v_question ->> 'question_id')::uuid;
    v_question_order := (v_question ->> 'question_order')::integer;
    v_marks := (v_question ->> 'marks')::numeric;

    if v_question_order is null
      or v_question_order < 1
      or v_marks is null
      or v_marks <= 0
      or v_marks > 99999.99
      or not exists (
        select 1 from public.questions q
        where q.id = v_question_id
      )
    then
      raise exception 'Question selection is invalid'
        using errcode = '22023';
    end if;
  end loop;

  if exists (
    select 1
    from jsonb_array_elements(p_questions) with ordinality
      as question_row(question_value, position)
    where (question_value ->> 'question_order')::integer <> position
  ) then
    raise exception 'Question order must be consecutive'
      using errcode = '22023';
  end if;

  if v_test_id is not null then
    select status into v_existing_status
    from public.tests
    where id = v_test_id
    for update;
    if not found then
      raise exception 'Test not found'
        using errcode = 'P0002';
    end if;
    if v_existing_status = 'completed' and v_status <> 'completed' then
      raise exception 'Completed tests cannot be reopened'
        using errcode = '22023';
    end if;
    if v_status = 'completed'
      and v_existing_status not in ('published', 'scheduled', 'active', 'completed')
    then
      raise exception 'Only a published test can be marked completed'
        using errcode = '22023';
    end if;
    if exists (
      select 1 from public.test_attempts a where a.test_id = v_test_id
    ) then
      raise exception 'Tests with attempts cannot be edited'
        using errcode = '55000';
    end if;
  elsif v_status = 'completed' then
    raise exception 'A new test cannot be created as completed'
      using errcode = '22023';
  end if;

  if v_test_id is null then
    insert into public.tests (
      title, description, category, test_type, status, duration_minutes,
      start_at, end_at, negative_marking, random_question_order,
      random_option_order, max_attempts, instructions, created_by,
      passing_percentage, all_colleges
    )
    values (
      v_title, v_description, v_category, v_test_type, v_status, v_duration,
      v_start_at, v_end_at, v_negative_marking, v_random_question_order,
      v_random_option_order, v_max_attempts, v_instructions, auth.uid(),
      v_passing_percentage, v_all_colleges
    )
    returning id into v_test_id;
  else
    update public.tests
    set title = v_title,
        description = v_description,
        category = v_category,
        test_type = v_test_type,
        status = v_status,
        duration_minutes = v_duration,
        start_at = v_start_at,
        end_at = v_end_at,
        negative_marking = v_negative_marking,
        random_question_order = v_random_question_order,
        random_option_order = v_random_option_order,
        max_attempts = v_max_attempts,
        instructions = v_instructions,
        passing_percentage = v_passing_percentage,
        all_colleges = v_all_colleges,
        updated_at = now()
    where id = v_test_id;

    if not found then
      raise exception 'Test not found'
        using errcode = 'P0002';
    end if;
  end if;

  delete from public.test_questions where test_id = v_test_id;
  for v_question in
    select question_value
    from jsonb_array_elements(p_questions) with ordinality
      as question_row(question_value, position)
    order by position
  loop
    insert into public.test_questions (test_id, question_id, question_order, marks)
    values (
      v_test_id,
      (v_question ->> 'question_id')::uuid,
      (v_question ->> 'question_order')::integer,
      (v_question ->> 'marks')::numeric
    );
  end loop;

  delete from public.test_colleges where test_id = v_test_id;
  if not v_all_colleges then
    insert into public.test_colleges (test_id, college_id)
    select v_test_id, assigned.college_id
    from unnest(v_college_ids) as assigned(college_id);
  end if;

  return v_test_id;
end;
$$;

revoke all on function public.save_test_management(jsonb, jsonb, uuid[]) from public, anon;
grant execute on function public.save_test_management(jsonb, jsonb, uuid[]) to authenticated;

create or replace function public.duplicate_test_management(p_test_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_source public.tests%rowtype;
  v_copy_id uuid;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can duplicate tests'
      using errcode = '42501';
  end if;

  select * into v_source
  from public.tests
  where id = p_test_id
  for share;

  if not found then
    raise exception 'Test not found'
      using errcode = 'P0002';
  end if;

  insert into public.tests (
    title, description, category, test_type, status, duration_minutes,
    start_at, end_at, negative_marking, random_question_order,
    random_option_order, max_attempts, instructions, created_by,
    passing_percentage, all_colleges
  )
  values (
    left(v_source.title || ' (Copy)', 200),
    v_source.description,
    v_source.category,
    v_source.test_type,
    'draft',
    v_source.duration_minutes,
    null,
    null,
    v_source.negative_marking,
    v_source.random_question_order,
    v_source.random_option_order,
    v_source.max_attempts,
    v_source.instructions,
    auth.uid(),
    v_source.passing_percentage,
    v_source.all_colleges
  )
  returning id into v_copy_id;

  insert into public.test_questions (test_id, question_id, question_order, marks)
  select v_copy_id, question_id, question_order, marks
  from public.test_questions
  where test_id = p_test_id;

  insert into public.test_colleges (test_id, college_id)
  select v_copy_id, college_id
  from public.test_colleges
  where test_id = p_test_id;

  return v_copy_id;
end;
$$;

revoke all on function public.duplicate_test_management(uuid) from public, anon;
grant execute on function public.duplicate_test_management(uuid) to authenticated;

create or replace function public.set_test_management_status(
  p_test_id uuid,
  p_status text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_test public.tests%rowtype;
  v_status public.test_status;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can publish or deactivate tests'
      using errcode = '42501';
  end if;

  select * into v_test
  from public.tests
  where id = p_test_id
  for update;

  if not found then
    raise exception 'Test not found'
      using errcode = 'P0002';
  end if;

  if p_status = 'published' then
    if v_test.status = 'completed' then
      raise exception 'Completed tests cannot be republished; duplicate the test instead'
        using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.test_questions tq where tq.test_id = p_test_id
    ) then
      raise exception 'Add at least one question before publishing'
        using errcode = '22023';
    end if;
    if v_test.test_type = 'scheduled'
      and (v_test.start_at is null or v_test.end_at is null or v_test.end_at <= v_test.start_at)
    then
      raise exception 'Scheduled tests require a valid start and end time'
        using errcode = '22023';
    end if;
    if v_test.end_at is not null and v_test.end_at <= clock_timestamp() then
      raise exception 'Published tests must have an end time in the future'
        using errcode = '22023';
    end if;
    v_status := case
      when v_test.test_type = 'scheduled' then 'scheduled'::public.test_status
      else 'published'::public.test_status
    end;
  elsif p_status = 'completed' then
    if v_test.status not in ('published', 'scheduled', 'active') then
      raise exception 'Only a published test can be marked completed'
        using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.test_questions tq where tq.test_id = p_test_id
    ) then
      raise exception 'Add at least one question before completing this test'
        using errcode = '22023';
    end if;
    if exists (
      select 1 from public.test_attempts a
      where a.test_id = p_test_id
        and not a.submitted
        and a.expires_at > now()
    ) then
      raise exception 'This test has students with attempts in progress'
        using errcode = '55000';
    end if;
    v_status := 'completed';
  elsif p_status = 'inactive' then
    if exists (
      select 1 from public.test_attempts a
      where a.test_id = p_test_id
        and not a.submitted
        and a.expires_at > now()
    ) then
      raise exception 'This test has students with attempts in progress'
        using errcode = '55000';
    end if;
    v_status := 'archived';
  else
    raise exception 'Unsupported test status'
      using errcode = '22023';
  end if;

  update public.tests
  set status = v_status,
      updated_at = now()
  where id = p_test_id;

  return v_status::text;
end;
$$;

revoke all on function public.set_test_management_status(uuid, text) from public, anon;
grant execute on function public.set_test_management_status(uuid, text) to authenticated;

create or replace function public.delete_draft_test(p_test_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_test public.tests%rowtype;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can delete tests'
      using errcode = '42501';
  end if;

  select * into v_test
  from public.tests
  where id = p_test_id
  for update;

  if not found then
    return 'not_found';
  end if;
  if v_test.status <> 'draft' then
    return 'not_draft';
  end if;
  if exists (
    select 1 from public.test_attempts a where a.test_id = p_test_id
  ) then
    return 'has_attempts';
  end if;

  delete from public.tests where id = p_test_id;
  return 'deleted';
end;
$$;

revoke all on function public.delete_draft_test(uuid) from public, anon;
grant execute on function public.delete_draft_test(uuid) to authenticated;

revoke insert, update, delete on public.tests from authenticated;
revoke insert, update, delete on public.test_questions from authenticated;
revoke insert, update, delete on public.test_colleges from authenticated;
