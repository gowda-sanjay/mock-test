alter table public.results
  add column max_marks numeric(10,2),
  add column positive_marks numeric(10,2),
  add column negative_marks numeric(10,2);

create index if not exists results_test_idx on public.results(test_id);
create index if not exists results_created_at_idx on public.results(created_at desc);
create index if not exists result_publications_published_at_idx
  on public.result_publications(published_at desc);

create or replace function public.capture_result_mark_breakdown()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_negative_marking boolean;
begin
  select t.negative_marking into v_negative_marking
  from public.tests t
  where t.id = new.test_id;

  select
    coalesce(sum(tq.marks), 0)::numeric(10,2),
    coalesce(sum(case when selected.is_correct then tq.marks else 0 end), 0)::numeric(10,2),
    coalesce(sum(
      case
        when sa.selected_option_id is not null
          and selected.is_correct is distinct from true
          and coalesce(v_negative_marking, false)
          then q.negative_marks
        else 0
      end
    ), 0)::numeric(10,2)
  into new.max_marks, new.positive_marks, new.negative_marks
  from public.test_questions tq
  join public.questions q on q.id = tq.question_id
  left join public.student_answers sa
    on sa.attempt_id = new.attempt_id
    and sa.question_id = tq.question_id
  left join public.question_options selected
    on selected.id = sa.selected_option_id
    and selected.question_id = tq.question_id
  where tq.test_id = new.test_id;

  return new;
end;
$$;

revoke all on function public.capture_result_mark_breakdown() from public, anon, authenticated;

create trigger capture_result_mark_breakdown_before_insert
  before insert on public.results
  for each row execute function public.capture_result_mark_breakdown();

with result_mark_breakdown as (
  select
    r.id as result_id,
    coalesce(sum(tq.marks), 0)::numeric(10,2) as max_marks,
    coalesce(sum(case when selected.is_correct then tq.marks else 0 end), 0)::numeric(10,2)
      as positive_marks,
    coalesce(sum(
      case
        when sa.selected_option_id is not null
          and selected.is_correct is distinct from true
          and t.negative_marking
          then q.negative_marks
        else 0
      end
    ), 0)::numeric(10,2) as negative_marks
  from public.results r
  join public.tests t on t.id = r.test_id
  join public.test_questions tq on tq.test_id = r.test_id
  join public.questions q on q.id = tq.question_id
  left join public.student_answers sa
    on sa.attempt_id = r.attempt_id
    and sa.question_id = tq.question_id
  left join public.question_options selected
    on selected.id = sa.selected_option_id
    and selected.question_id = tq.question_id
  group by r.id
)
update public.results r
set max_marks = breakdown.max_marks,
    positive_marks = breakdown.positive_marks,
    negative_marks = breakdown.negative_marks
from result_mark_breakdown breakdown
where breakdown.result_id = r.id;

create policy "admins read submitted answers" on public.student_answers
  for select using (public.is_super_admin());

create or replace function public.student_can_read_published_result(
  p_result_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.results r
    join public.result_publications rp on rp.result_id = r.id
    where r.id = p_result_id
      and r.student_id = auth.uid()
      and r.approval_status = 'approved'
  );
$$;

revoke all on function public.student_can_read_published_result(uuid) from public, anon;
grant execute on function public.student_can_read_published_result(uuid) to authenticated;

drop policy if exists "students read published own results" on public.results;
create policy "students read published own results" on public.results
  for select using (
    public.student_can_read_published_result(id)
  );

drop policy if exists "students read own published result publications"
  on public.result_publications;
create policy "students read own published result publications"
  on public.result_publications
  for select using (
    public.student_can_read_published_result(result_id)
  );

revoke insert, update, delete on public.results from public, anon, authenticated;
revoke insert, update, delete on public.result_publications from public, anon, authenticated;

create or replace function public.admin_results_summary()
returns table(
  total_submissions bigint,
  pending_approval bigint,
  approved_results bigint,
  published_results bigint,
  average_score numeric,
  highest_score numeric
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can view result analytics'
      using errcode = '42501';
  end if;

  return query
  select
    count(*)::bigint,
    count(*) filter (where r.approval_status = 'pending')::bigint,
    count(*) filter (where r.approval_status = 'approved')::bigint,
    count(*) filter (where exists (
      select 1 from public.result_publications rp where rp.result_id = r.id
    ))::bigint,
    coalesce(round(avg(r.percentage), 2), 0)::numeric,
    coalesce(max(r.percentage), 0)::numeric
  from public.results r;
end;
$$;

revoke all on function public.admin_results_summary() from public, anon;
grant execute on function public.admin_results_summary() to authenticated;

create or replace function public.admin_results_by_college()
returns table(
  college_id uuid,
  college_name text,
  submissions bigint,
  average_score numeric,
  highest_score numeric
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can view college result analytics'
      using errcode = '42501';
  end if;

  return query
  select
    c.id,
    coalesce(c.name, 'Not assigned'),
    count(r.id)::bigint,
    round(avg(r.percentage), 2)::numeric,
    max(r.percentage)::numeric
  from public.results r
  join public.profiles p on p.id = r.student_id
  left join public.colleges c on c.id = p.college_id
  group by c.id, c.name
  order by count(r.id) desc, coalesce(c.name, 'Not assigned');
end;
$$;

revoke all on function public.admin_results_by_college() from public, anon;
grant execute on function public.admin_results_by_college() to authenticated;

create or replace function public.admin_search_results(
  p_search text,
  p_college_id uuid,
  p_test_id uuid,
  p_date_from date,
  p_date_to date,
  p_status text,
  p_page integer,
  p_page_size integer
)
returns table(
  result_id uuid,
  student_id uuid,
  student_name text,
  student_email text,
  college_id uuid,
  college_name text,
  test_id uuid,
  test_name text,
  submitted_at timestamptz,
  total_questions integer,
  correct_answers integer,
  incorrect_answers integer,
  unanswered_questions integer,
  max_marks numeric,
  positive_marks numeric,
  negative_marks numeric,
  total_marks numeric,
  percentage numeric,
  approval_status text,
  is_published boolean,
  published_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_status text := coalesce(nullif(trim(p_status), ''), 'all');
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 20), 1), 500);
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can search results'
      using errcode = '42501';
  end if;
  if length(coalesce(v_search, '')) > 120
    or v_status not in ('all', 'pending', 'approved', 'rejected', 'published')
    or (p_date_from is not null and p_date_to is not null and p_date_from > p_date_to)
  then
    raise exception 'Result filters are invalid'
      using errcode = '22023';
  end if;

  return query
  select
    r.id,
    p.id,
    p.full_name,
    p.email,
    c.id,
    coalesce(c.name, 'Not assigned'),
    t.id,
    t.title,
    coalesce(a.submitted_at, r.created_at),
    r.total_questions,
    r.correct_answers,
    r.incorrect_answers,
    r.unanswered_questions,
    r.max_marks,
    r.positive_marks,
    r.negative_marks,
    r.total_marks,
    r.percentage,
    r.approval_status::text,
    (rp.result_id is not null),
    rp.published_at,
    count(*) over()::bigint
  from public.results r
  join public.profiles p on p.id = r.student_id
  left join public.colleges c on c.id = p.college_id
  join public.tests t on t.id = r.test_id
  left join public.test_attempts a on a.id = r.attempt_id
  left join public.result_publications rp on rp.result_id = r.id
  where (
      v_search is null
      or p.full_name ilike '%' || v_search || '%'
      or p.email ilike '%' || v_search || '%'
      or t.title ilike '%' || v_search || '%'
    )
    and (p_college_id is null or p.college_id = p_college_id)
    and (p_test_id is null or r.test_id = p_test_id)
    and (
      p_date_from is null
      or (coalesce(a.submitted_at, r.created_at) at time zone 'UTC')::date >= p_date_from
    )
    and (
      p_date_to is null
      or (coalesce(a.submitted_at, r.created_at) at time zone 'UTC')::date <= p_date_to
    )
    and (
      v_status = 'all'
      or (v_status = 'pending' and r.approval_status = 'pending')
      or (v_status = 'approved' and r.approval_status = 'approved')
      or (v_status = 'rejected' and r.approval_status = 'rejected')
      or (v_status = 'published' and rp.result_id is not null)
    )
  order by coalesce(a.submitted_at, r.created_at) desc, r.id
  limit v_page_size
  offset ((v_page - 1) * v_page_size);
end;
$$;

revoke all on function public.admin_search_results(text, uuid, uuid, date, date, text, integer, integer) from public, anon;
grant execute on function public.admin_search_results(text, uuid, uuid, date, date, text, integer, integer) to authenticated;

create or replace function public.admin_review_result(
  p_result_id uuid,
  p_decision text,
  p_administrative_notes text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_result public.results%rowtype;
  v_notes text := nullif(trim(coalesce(p_administrative_notes, '')), '');
  v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can review results'
      using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected')
    or length(coalesce(v_notes, '')) > 2000
  then
    raise exception 'Result decision or remarks are invalid'
      using errcode = '22023';
  end if;

  select * into v_result
  from public.results r
  where r.id = p_result_id
  for update;

  if not found then
    raise exception 'Result not found'
      using errcode = 'P0002';
  end if;
  if v_result.approval_status <> 'pending' then
    raise exception 'Only pending results can be approved or rejected'
      using errcode = '55000';
  end if;

  update public.results
  set approval_status = p_decision::public.approval_status,
      administrative_notes = v_notes,
      approved_by = case when p_decision = 'approved' then auth.uid() else null end,
      approved_at = case when p_decision = 'approved' then v_now else null end
  where id = p_result_id;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    case when p_decision = 'approved' then 'result_approved' else 'result_rejected' end,
    'result',
    p_result_id,
    jsonb_build_object(
      'from_status', 'pending',
      'to_status', p_decision,
      'administrative_notes', v_notes
    )
  );

  return p_decision;
end;
$$;

revoke all on function public.admin_review_result(uuid, text, text) from public, anon;
grant execute on function public.admin_review_result(uuid, text, text) to authenticated;

create or replace function public.admin_publish_result(p_result_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_result public.results%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can publish results'
      using errcode = '42501';
  end if;

  select * into v_result
  from public.results r
  where r.id = p_result_id
  for update;

  if not found then
    raise exception 'Result not found'
      using errcode = 'P0002';
  end if;
  if v_result.approval_status <> 'approved' then
    raise exception 'Only approved results can be published'
      using errcode = '55000';
  end if;
  if exists (
    select 1 from public.result_publications rp where rp.result_id = p_result_id
  ) then
    return 'already_published';
  end if;

  insert into public.result_publications(result_id, published_by, published_at)
  values (p_result_id, auth.uid(), v_now);

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    'result_published',
    'result',
    p_result_id,
    jsonb_build_object('published_at', v_now)
  );

  return 'published';
end;
$$;

revoke all on function public.admin_publish_result(uuid) from public, anon;
grant execute on function public.admin_publish_result(uuid) to authenticated;
