create or replace function public.admin_reports_analytics(
  p_date_from date,
  p_date_to date,
  p_college_id uuid,
  p_test_id uuid,
  p_department text,
  p_status text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_report jsonb;
  v_status text := coalesce(nullif(trim(p_status), ''), 'all');
  v_department text := nullif(trim(coalesce(p_department, '')), '');
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can view reports and analytics'
      using errcode = '42501';
  end if;

  if v_status not in ('all', 'pending', 'approved', 'rejected', 'published')
    or (p_date_from is not null and p_date_to is not null and p_date_from > p_date_to)
    or length(coalesce(v_department, '')) > 120
  then
    raise exception 'Report filters are invalid'
      using errcode = '22023';
  end if;

  with scoped_results as (
    select
      r.id,
      r.attempt_id,
      r.student_id,
      r.test_id,
      r.percentage,
      r.total_marks,
      r.approval_status::text as approval_status,
      p.college_id,
      p.department,
      c.name as college_name,
      t.title as test_name,
      t.status::text as test_status,
      t.passing_percentage,
      coalesce(a.submitted_at, r.created_at) as submitted_at,
      rp.result_id is not null as is_published,
      rp.published_at
    from public.results r
    join public.profiles p on p.id = r.student_id
    join public.tests t on t.id = r.test_id
    left join public.colleges c on c.id = p.college_id
    left join public.test_attempts a on a.id = r.attempt_id
    left join public.result_publications rp on rp.result_id = r.id
    where (p_college_id is null or p.college_id = p_college_id)
      and (p_test_id is null or r.test_id = p_test_id)
      and (v_department is null or p.department = v_department)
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
  ),
  student_scope as (
    select p.id, p.college_id, p.department, p.qualification, p.is_active, p.created_at
    from public.profiles p
    where p.role = 'student'
      and (p_college_id is null or p.college_id = p_college_id)
      and (v_department is null or p.department = v_department)
      and (
        p_date_from is null
        or (p.created_at at time zone 'UTC')::date >= p_date_from
      )
      and (
        p_date_to is null
        or (p.created_at at time zone 'UTC')::date <= p_date_to
      )
      and (
        (p_test_id is null and v_status = 'all')
        or exists (
          select 1 from scoped_results sr where sr.student_id = p.id
        )
      )
  ),
  eligible_tests as (
    select t.id, t.title, t.status::text as status, t.passing_percentage,
      t.all_colleges
    from public.tests t
    where (p_test_id is null or t.id = p_test_id)
      and (
        p_date_from is null
        or (t.created_at at time zone 'UTC')::date >= p_date_from
      )
      and (
        p_date_to is null
        or (t.created_at at time zone 'UTC')::date <= p_date_to
      )
      and (
        p_college_id is null
        or t.all_colleges
        or exists (
          select 1 from public.test_colleges tc
          where tc.test_id = t.id and tc.college_id = p_college_id
        )
      )
      and (
        v_department is null
        or exists (
          select 1 from public.profiles p
          where p.role = 'student'
            and p.is_active
            and p.department = v_department
            and p.college_id is not null
            and (p_college_id is null or p.college_id = p_college_id)
            and (t.all_colleges or exists (
              select 1 from public.test_colleges tc
              where tc.test_id = t.id and tc.college_id = p.college_id
            ))
        )
      )
      and (
        v_status = 'all'
        or exists (
            select 1 from scoped_results sr where sr.test_id = t.id
        )
      )
  ),
  attempt_scope as (
    select a.id, a.test_id, a.student_id, a.submitted, a.started_at, a.submitted_at
    from public.test_attempts a
    join public.profiles p on p.id = a.student_id
    left join public.results r on r.attempt_id = a.id
    left join public.result_publications rp on rp.result_id = r.id
    where (p_college_id is null or p.college_id = p_college_id)
      and (p_test_id is null or a.test_id = p_test_id)
      and (v_department is null or p.department = v_department)
      and (
        p_date_from is null
        or (coalesce(a.submitted_at, a.started_at) at time zone 'UTC')::date >= p_date_from
      )
      and (
        p_date_to is null
        or (coalesce(a.submitted_at, a.started_at) at time zone 'UTC')::date <= p_date_to
      )
      and (
        v_status = 'all'
        or (v_status = 'pending' and r.approval_status = 'pending')
        or (v_status = 'approved' and r.approval_status = 'approved')
        or (v_status = 'rejected' and r.approval_status = 'rejected')
        or (v_status = 'published' and rp.result_id is not null)
      )
  ),
  question_events as (
    select
      q.id,
      q.question_text,
      q.category,
      q.difficulty,
      sa.selected_option_id,
      selected.is_correct
    from scoped_results sr
    join public.test_questions tq on tq.test_id = sr.test_id
    join public.questions q on q.id = tq.question_id
    left join public.student_answers sa
      on sa.attempt_id = sr.attempt_id
      and sa.question_id = q.id
    left join public.question_options selected
      on selected.id = sa.selected_option_id
      and selected.question_id = q.id
  )
  select jsonb_build_object(
    'overview', (
      select jsonb_build_object(
        'total_students', (select count(*) from student_scope),
        'active_students', (select count(*) from student_scope where is_active),
        'inactive_students', (select count(*) from student_scope where not is_active),
        'total_colleges', (
          select count(*) from public.colleges c
          where p_college_id is null or c.id = p_college_id
        ),
        'total_tests', (select count(*) from eligible_tests),
        'published_tests', (
          select count(*) from eligible_tests where status = 'published'
        ),
        'scheduled_tests', (
          select count(*) from eligible_tests where status = 'scheduled'
        ),
        'completed_tests', (
          select count(*) from eligible_tests where status = 'completed'
        ),
        'total_attempts', (select count(*) from attempt_scope),
        'completed_examinations', (
          select count(*) from attempt_scope where submitted
        ),
        'pending_approvals', (
          select count(*) from scoped_results where approval_status = 'pending'
        ),
        'published_results', (
          select count(*) from scoped_results where is_published
        ),
        'average_score', coalesce((
          select round(avg(percentage), 2) from scoped_results
        ), 0),
        'overall_pass_percentage', coalesce((
          select round(
            100.0 * count(*) filter (where percentage >= passing_percentage)
            / nullif(count(*), 0),
            2
          ) from scoped_results
        ), 0)
      )
    ),
    'monthly_registrations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'month', to_char(month_start, 'YYYY-MM'),
        'registrations', registrations
      ) order by month_start)
      from (
        select date_trunc('month', created_at) as month_start, count(*) as registrations
        from student_scope
        group by date_trunc('month', created_at)
      ) registration_months
    ), '[]'::jsonb),
    'department_distribution', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'count', count)
        order by count desc, name)
      from (
        select coalesce(nullif(trim(department), ''), 'Not specified') as name,
          count(*) as count
        from student_scope group by 1
      ) department_rows
    ), '[]'::jsonb),
    'qualification_distribution', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'count', count)
        order by count desc, name)
      from (
        select coalesce(nullif(trim(qualification), ''), 'Not specified') as name,
          count(*) as count
        from student_scope group by 1
      ) qualification_rows
    ), '[]'::jsonb),
    'college_performance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'college_id', c.id,
        'college_name', c.name,
        'registered_students', coalesce(students.student_count, 0),
        'test_participation', coalesce(performance.participation, 0),
        'average_score', performance.average_score,
        'pass_percentage', coalesce(performance.pass_percentage, 0),
        'highest_score', performance.highest_score
      ) order by coalesce(performance.average_score, 0) desc, c.name)
      from public.colleges c
      left join lateral (
        select count(*) as student_count
        from student_scope ss where ss.college_id = c.id
      ) students on true
      left join lateral (
        select
          count(distinct sr.student_id) as participation,
          round(avg(sr.percentage), 2) as average_score,
          round(
            100.0 * count(*) filter (where sr.percentage >= sr.passing_percentage)
            / nullif(count(*), 0),
            2
          ) as pass_percentage,
          max(sr.percentage) as highest_score
        from scoped_results sr where sr.college_id = c.id
      ) performance on true
      where p_college_id is null or c.id = p_college_id
    ), '[]'::jsonb),
    'test_performance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'test_id', t.id,
        'test_name', t.title,
        'status', t.status,
        'participation', coalesce(participation.participation, 0),
        'eligible_students', coalesce(eligible.student_count, 0),
        'participation_rate', coalesce(
          round(100.0 * participation.participation / nullif(eligible.student_count, 0), 2),
          0
        ),
        'average_score', performance.average_score,
        'highest_score', performance.highest_score,
        'lowest_score', performance.lowest_score,
        'pass_percentage', coalesce(performance.pass_percentage, 0),
        'fail_percentage', coalesce(100 - performance.pass_percentage, 0)
      ) order by coalesce(participation.participation, 0) desc, t.title)
      from eligible_tests t
      left join lateral (
        select count(distinct a.student_id) filter (where a.submitted) as participation
        from attempt_scope a
        where a.test_id = t.id
      ) participation on true
      left join lateral (
        select
          round(avg(sr.percentage), 2) as average_score,
          max(sr.percentage) as highest_score,
          min(sr.percentage) as lowest_score,
          round(
            100.0 * count(sr.id) filter (where sr.percentage >= sr.passing_percentage)
            / nullif(count(sr.id), 0),
            2
          ) as pass_percentage
        from scoped_results sr where sr.test_id = t.id
      ) performance on true
      left join lateral (
        select count(*) as student_count
        from public.profiles p
        where p.role = 'student' and p.is_active
          and (v_department is null or p.department = v_department)
          and (p_college_id is null or p.college_id = p_college_id)
          and p.college_id is not null
          and (
            t.all_colleges
            or exists (
              select 1 from public.test_colleges tc
              where tc.test_id = t.id and tc.college_id = p.college_id
            )
          )
      ) eligible on true
    ), '[]'::jsonb),
    'question_performance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'question_id', question_id,
        'question_text', question_text,
        'category', category,
        'difficulty', difficulty,
        'answered', answered,
        'correct', correct,
        'incorrect', incorrect,
        'unanswered', unanswered,
        'correct_percentage', correct_percentage,
        'incorrect_percentage', incorrect_percentage,
        'unanswered_percentage', unanswered_percentage
      ) order by answered desc, question_text)
      from (
        select
          id as question_id,
          left(question_text, 240) as question_text,
          category,
          difficulty,
          count(*) filter (where selected_option_id is not null) as answered,
          count(*) filter (where is_correct is true) as correct,
          count(*) filter (
            where selected_option_id is not null and is_correct is distinct from true
          ) as incorrect,
          count(*) filter (where selected_option_id is null) as unanswered,
          round(100.0 * count(*) filter (where is_correct is true) / nullif(count(*), 0), 2)
            as correct_percentage,
          round(100.0 * count(*) filter (
            where selected_option_id is not null and is_correct is distinct from true
          ) / nullif(count(*), 0), 2) as incorrect_percentage,
          round(100.0 * count(*) filter (where selected_option_id is null) / nullif(count(*), 0), 2)
            as unanswered_percentage
        from question_events
        group by id, question_text, category, difficulty
        order by answered desc, question_text
        limit 15
      ) question_rows
    ), '[]'::jsonb),
    'category_performance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', name,
        'questions', questions,
        'correct', correct,
        'incorrect', incorrect,
        'unanswered', unanswered,
        'accuracy', accuracy
      ) order by accuracy desc, name)
      from (
        select
          category as name,
          count(*) as questions,
          count(*) filter (where is_correct is true) as correct,
          count(*) filter (
            where selected_option_id is not null and is_correct is distinct from true
          ) as incorrect,
          count(*) filter (where selected_option_id is null) as unanswered,
          round(100.0 * count(*) filter (where is_correct is true) / nullif(count(*), 0), 2)
            as accuracy
        from question_events
        group by category
      ) category_rows
    ), '[]'::jsonb),
    'difficulty_performance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', name,
        'questions', questions,
        'accuracy', accuracy
      ) order by name)
      from (
        select
          initcap(difficulty) as name,
          count(*) as questions,
          round(100.0 * count(*) filter (where is_correct is true) / nullif(count(*), 0), 2)
            as accuracy
        from question_events
        group by difficulty
      ) difficulty_rows
    ), '[]'::jsonb)
  )
  into v_report;

  return v_report;
end;
$$;

revoke all on function public.admin_reports_analytics(date, date, uuid, uuid, text, text)
  from public, anon;
grant execute on function public.admin_reports_analytics(date, date, uuid, uuid, text, text)
  to authenticated;
