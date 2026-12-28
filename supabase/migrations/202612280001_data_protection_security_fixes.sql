create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'super_admin'
      and p.is_active
  );
$$;

revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated;

drop policy if exists "students read questions in open tests" on public.questions;
drop policy if exists "students read questions in active attempts" on public.questions;

revoke select on public.questions from public, anon, authenticated;
revoke select on public.question_options from public, anon, authenticated;

create or replace view public.admin_questions
with (security_barrier = true, security_invoker = false)
as
select
  q.id,
  q.question_text,
  q.category,
  q.difficulty,
  q.marks,
  q.negative_marks,
  q.explanation,
  q.is_active,
  q.created_by,
  q.created_at,
  q.updated_at
from public.questions q
where public.is_super_admin();

create or replace view public.admin_question_options
with (security_barrier = true, security_invoker = false)
as
select
  qo.id,
  qo.question_id,
  qo.option_text,
  qo.is_correct,
  qo.option_order
from public.question_options qo
where public.is_super_admin();

create or replace view public.student_exam_questions
with (security_barrier = true, security_invoker = false)
as
select q.id, q.question_text
from public.questions q
where exists (
  select 1
  from public.test_questions tq
  join public.test_attempts a on a.test_id = tq.test_id
  join public.profiles p on p.id = a.student_id
  where tq.question_id = q.id
    and p.id = auth.uid()
    and p.role = 'student'
    and p.is_active
    and not a.submitted
    and a.expires_at > statement_timestamp()
);

create or replace view public.public_question_options
with (security_barrier = true, security_invoker = false)
as
select qo.id, qo.question_id, qo.option_text, qo.option_order
from public.question_options qo
where exists (
  select 1
  from public.test_questions tq
  join public.test_attempts a on a.test_id = tq.test_id
  join public.profiles p on p.id = a.student_id
  where tq.question_id = qo.question_id
    and p.id = auth.uid()
    and p.role = 'student'
    and p.is_active
    and not a.submitted
    and a.expires_at > statement_timestamp()
);

revoke all on public.admin_questions from public, anon, authenticated;
revoke all on public.admin_question_options from public, anon, authenticated;
revoke all on public.student_exam_questions from public, anon, authenticated;
revoke all on public.public_question_options from public, anon, authenticated;
grant select on public.admin_questions to authenticated;
grant select on public.admin_question_options to authenticated;
grant select on public.student_exam_questions to authenticated;
grant select on public.public_question_options to authenticated;

create or replace function public.find_question_text_duplicates(
  p_question_texts text[]
)
returns table(normalized_text text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only active Super Admins can check question duplicates'
      using errcode = '42501';
  end if;

  if p_question_texts is null or cardinality(p_question_texts) > 500 then
    raise exception 'Question duplicate check accepts at most 500 rows'
      using errcode = '22023';
  end if;

  return query
  with incoming as (
    select lower(
      regexp_replace(
        regexp_replace(question_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
        '[[:space:]]+',
        ' ',
        'g'
      )
    ) as normalized_text
    from unnest(p_question_texts) as input(question_text)
  )
  select distinct lower(
    regexp_replace(
      regexp_replace(q.question_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
      '[[:space:]]+',
      ' ',
      'g'
    )
  )
  from public.questions q
  where lower(
    regexp_replace(
      regexp_replace(q.question_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
      '[[:space:]]+',
      ' ',
      'g'
    )
  ) in (select incoming.normalized_text from incoming);
end;
$$;

revoke all on function public.find_question_text_duplicates(text[]) from public, anon;
grant execute on function public.find_question_text_duplicates(text[]) to authenticated;

create or replace function public.delete_question_bank_item(p_question_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only active Super Admins can delete questions'
      using errcode = '42501';
  end if;

  delete from public.questions q
  where q.id = p_question_id;

  return found;
end;
$$;

revoke all on function public.delete_question_bank_item(uuid) from public, anon;
grant execute on function public.delete_question_bank_item(uuid) to authenticated;

create or replace function public.get_student_exam_state(p_attempt_id uuid)
returns table(server_now timestamptz, expires_at timestamptz, remaining_seconds integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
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

  return query
  select
    v_now,
    a.expires_at,
    greatest(0, ceil(extract(epoch from (a.expires_at - v_now)))::integer)
  from public.test_attempts a
  where a.id = p_attempt_id
    and a.student_id = auth.uid()
    and not a.submitted;
end;
$$;

revoke all on function public.get_student_exam_state(uuid) from public, anon;
grant execute on function public.get_student_exam_state(uuid) to authenticated;

create or replace function public.save_student_exam_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_selected_option_id uuid,
  p_marked_for_review boolean
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempt public.test_attempts%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'student'
      and p.is_active
  ) then
    return 'unauthorized';
  end if;

  select * into v_attempt
  from public.test_attempts a
  where a.id = p_attempt_id
    and a.student_id = auth.uid()
  for update;

  if not found then
    return 'unauthorized';
  end if;
  if v_attempt.submitted then
    return 'submitted';
  end if;
  if v_attempt.expires_at <= v_now then
    return 'expired';
  end if;
  if not exists (
    select 1 from public.test_questions tq
    where tq.test_id = v_attempt.test_id
      and tq.question_id = p_question_id
  ) then
    return 'invalid_question';
  end if;
  if p_selected_option_id is not null and not exists (
    select 1 from public.question_options qo
    where qo.id = p_selected_option_id
      and qo.question_id = p_question_id
  ) then
    return 'invalid_option';
  end if;

  if p_selected_option_id is null and not coalesce(p_marked_for_review, false) then
    delete from public.student_answers sa
    where sa.attempt_id = p_attempt_id
      and sa.question_id = p_question_id;
  else
    insert into public.student_answers (
      attempt_id,
      question_id,
      selected_option_id,
      marked_for_review,
      updated_at
    )
    values (
      p_attempt_id,
      p_question_id,
      p_selected_option_id,
      coalesce(p_marked_for_review, false),
      v_now
    )
    on conflict (attempt_id, question_id)
    do update set
      selected_option_id = excluded.selected_option_id,
      marked_for_review = excluded.marked_for_review,
      updated_at = excluded.updated_at;
  end if;

  return 'saved';
end;
$$;

revoke all on function public.save_student_exam_answer(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.save_student_exam_answer(uuid, uuid, uuid, boolean) to authenticated;

create or replace function public.submit_student_exam_attempt(
  p_attempt_id uuid,
  p_reason text,
  p_answers jsonb
)
returns table(outcome text, submitted_at timestamptz, submission_reason text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempt public.test_attempts%rowtype;
  v_test public.tests%rowtype;
  v_now timestamptz := clock_timestamp();
  v_reason text;
  v_answer jsonb;
  v_question_id uuid;
  v_option_id uuid;
  v_marked boolean;
  v_total_questions integer;
  v_correct integer;
  v_incorrect integer;
  v_unanswered integer;
  v_max_marks numeric(10,2);
  v_score numeric(10,2);
  v_percentage numeric(5,2);
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'student'
      and p.is_active
  ) then
    return query select 'unauthorized'::text, null::timestamptz, null::text;
    return;
  end if;

  select * into v_attempt
  from public.test_attempts a
  where a.id = p_attempt_id
    and a.student_id = auth.uid()
  for update;

  if not found then
    return query select 'unauthorized'::text, null::timestamptz, null::text;
    return;
  end if;

  if v_attempt.submitted then
    return query select
      'already_submitted'::text,
      v_attempt.submitted_at,
      v_attempt.submission_reason;
    return;
  end if;

  if p_reason is null
    or p_reason not in ('manual', 'time_expired', 'fullscreen_exit')
  then
    return query select 'invalid_reason'::text, null::timestamptz, null::text;
    return;
  end if;

  if v_attempt.expires_at <= v_now then
    v_reason := 'time_expired';
  elsif p_reason = 'time_expired' then
    return query select 'not_expired'::text, null::timestamptz, null::text;
    return;
  else
    v_reason := p_reason;
  end if;

  select * into v_test
  from public.tests t
  where t.id = v_attempt.test_id;

  if not found then
    raise exception 'Attempt test is unavailable'
      using errcode = 'P0002';
  end if;

  if v_reason <> 'time_expired' then
    if jsonb_typeof(p_answers) is distinct from 'array'
      or jsonb_array_length(p_answers) > 500
    then
      raise exception 'Submitted answers are invalid'
        using errcode = '22023';
    end if;

    if jsonb_array_length(p_answers) <> (
      select count(distinct (answer_value ->> 'question_id')::uuid)
      from jsonb_array_elements(p_answers) as answer_row(answer_value)
    ) then
      raise exception 'A question can only be submitted once'
        using errcode = '22023';
    end if;

    for v_answer in
      select answer_value
      from jsonb_array_elements(p_answers) as answer_row(answer_value)
    loop
      v_question_id := (v_answer ->> 'question_id')::uuid;
      v_option_id := nullif(v_answer ->> 'selected_option_id', '')::uuid;
      v_marked := coalesce((v_answer ->> 'marked_for_review')::boolean, false);

      if not exists (
        select 1 from public.test_questions tq
        where tq.test_id = v_attempt.test_id
          and tq.question_id = v_question_id
      ) then
        raise exception 'An answer question does not belong to this test'
          using errcode = '22023';
      end if;
      if v_option_id is not null and not exists (
        select 1 from public.question_options qo
        where qo.id = v_option_id
          and qo.question_id = v_question_id
      ) then
        raise exception 'An answer option does not belong to its question'
          using errcode = '22023';
      end if;

      if v_option_id is null and not v_marked then
        delete from public.student_answers sa
        where sa.attempt_id = p_attempt_id
          and sa.question_id = v_question_id;
      else
        insert into public.student_answers (
          attempt_id,
          question_id,
          selected_option_id,
          marked_for_review,
          updated_at
        )
        values (
          p_attempt_id,
          v_question_id,
          v_option_id,
          v_marked,
          v_now
        )
        on conflict (attempt_id, question_id)
        do update set
          selected_option_id = excluded.selected_option_id,
          marked_for_review = excluded.marked_for_review,
          updated_at = excluded.updated_at;
      end if;
    end loop;
  end if;

  select
    count(*)::integer,
    count(*) filter (where selected.is_correct)::integer,
    count(*) filter (
      where sa.selected_option_id is not null
        and selected.is_correct is distinct from true
    )::integer,
    count(*) filter (where sa.selected_option_id is null)::integer,
    coalesce(sum(tq.marks), 0)::numeric(10,2),
    greatest(
      0,
      coalesce(sum(
        case
          when selected.is_correct then tq.marks
          when sa.selected_option_id is not null and v_test.negative_marking
            then -q.negative_marks
          else 0
        end
      ), 0)
    )::numeric(10,2)
  into
    v_total_questions,
    v_correct,
    v_incorrect,
    v_unanswered,
    v_max_marks,
    v_score
  from public.test_questions tq
  join public.questions q on q.id = tq.question_id
  left join public.student_answers sa
    on sa.attempt_id = p_attempt_id
    and sa.question_id = tq.question_id
  left join public.question_options selected
    on selected.id = sa.selected_option_id
    and selected.question_id = tq.question_id
  where tq.test_id = v_attempt.test_id;

  if v_total_questions = 0 then
    raise exception 'The test has no questions to evaluate'
      using errcode = '22023';
  end if;

  v_percentage := case
    when v_max_marks > 0 then round(v_score / v_max_marks * 100, 2)
    else 0
  end;

  update public.test_attempts
  set submitted = true,
      submitted_at = v_now,
      submission_reason = v_reason
  where id = p_attempt_id;

  insert into public.results (
    attempt_id,
    student_id,
    test_id,
    total_questions,
    correct_answers,
    incorrect_answers,
    unanswered_questions,
    total_marks,
    percentage,
    time_taken_seconds,
    approval_status
  )
  values (
    p_attempt_id,
    auth.uid(),
    v_attempt.test_id,
    v_total_questions,
    v_correct,
    v_incorrect,
    v_unanswered,
    v_score,
    v_percentage,
    greatest(0, floor(extract(epoch from (v_now - v_attempt.started_at)))::integer),
    'pending'
  )
  on conflict (attempt_id) do nothing;

  return query select 'submitted'::text, v_now, v_reason;
end;
$$;

revoke all on function public.submit_student_exam_attempt(uuid, text, jsonb) from public, anon;
grant execute on function public.submit_student_exam_attempt(uuid, text, jsonb) to authenticated;
