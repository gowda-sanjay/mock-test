drop policy if exists "students read active published tests" on public.tests;
drop policy if exists "students read tests from their own attempts" on public.tests;

create policy "students read active published tests" on public.tests
  for select
  to authenticated
  using (
    public.is_super_admin()
    or (
      status in ('published', 'scheduled', 'active')
      and public.student_can_access_test(id)
    )
  );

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

  if not public.student_can_access_test(v_test.id) then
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

  if not public.student_can_access_test(v_test.id) then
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

create or replace function public.get_student_exam_instructions(p_test_id uuid)
returns table(total_questions bigint, total_marks numeric)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'student'
      and p.is_active
  ) then
    raise exception 'Active student authentication is required'
      using errcode = '42501';
  end if;

  if not public.student_can_access_test(p_test_id)
    or not exists (
      select 1
      from public.tests t
      where t.id = p_test_id
        and t.status in ('published', 'scheduled', 'active')
        and (t.start_at is null or t.start_at <= v_now)
        and (
          t.status <> 'scheduled'
          or (t.start_at is not null and t.end_at is not null)
        )
        and (t.end_at is null or t.end_at > v_now)
        and exists (
          select 1
          from public.test_questions tq
          where tq.test_id = t.id
        )
    )
  then
    raise exception 'Assessment is unavailable to this student'
      using errcode = '42501';
  end if;

  return query
  select count(*)::bigint, coalesce(sum(tq.marks), 0)::numeric
  from public.test_questions tq
  where tq.test_id = p_test_id;
end;
$$;

revoke all on function public.get_student_exam_instructions(uuid)
  from public, anon;
grant execute on function public.get_student_exam_instructions(uuid)
  to authenticated;

revoke all on function public.validate_test_access_code(uuid, text)
  from public, anon;
grant execute on function public.validate_test_access_code(uuid, text)
  to authenticated;

revoke all on function public.start_test_with_access_code(uuid, text)
  from public, anon;
grant execute on function public.start_test_with_access_code(uuid, text)
  to authenticated;
