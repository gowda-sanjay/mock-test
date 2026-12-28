alter table public.access_codes
  rename column max_registrations to max_uses;

alter table public.access_codes
  rename column registration_count to usage_count;

alter table public.profiles
  alter column cgpa type numeric(4,2)
  using cgpa::numeric(4,2);

alter table public.test_attempts
  add column access_code_id uuid references public.access_codes(id) on delete restrict;

create index test_attempts_access_code_idx
  on public.test_attempts(access_code_id);

create or replace function public.create_student_profile_after_signup()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_cgpa numeric(4,2);
begin
  if v_metadata ->> 'account_type' is distinct from 'student' then
    return new;
  end if;

  if coalesce(v_metadata ->> 'cgpa', '') ~ '^(0|[1-9]|10)(\.[0-9]{1,2})?$' then
    v_cgpa := (v_metadata ->> 'cgpa')::numeric(4,2);
  end if;

  insert into public.profiles (
    id,
    role,
    full_name,
    contact_number,
    email,
    qualification,
    department,
    semester,
    cgpa,
    address,
    gender
  )
  values (
    new.id,
    'student',
    coalesce(nullif(trim(v_metadata ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    nullif(trim(v_metadata ->> 'contact_number'), ''),
    new.email,
    nullif(trim(v_metadata ->> 'qualification'), ''),
    nullif(trim(v_metadata ->> 'department'), ''),
    nullif(trim(v_metadata ->> 'semester'), ''),
    v_cgpa,
    nullif(trim(v_metadata ->> 'address'), ''),
    nullif(trim(v_metadata ->> 'gender'), '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.create_student_profile_after_signup() from public, anon, authenticated;

create trigger on_auth_user_created_student_profile
  after insert on auth.users
  for each row execute function public.create_student_profile_after_signup();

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
    or (v_test.start_at is not null and v_test.start_at > v_now)
    or (v_test.status = 'scheduled' and v_test.start_at is null)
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
    or (v_test.start_at is not null and v_test.start_at > v_now)
    or (v_test.status = 'scheduled' and v_test.start_at is null)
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

revoke insert, update, delete on public.test_attempts from public, anon, authenticated;
