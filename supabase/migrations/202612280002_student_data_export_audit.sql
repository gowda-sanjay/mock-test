create or replace function public.audit_student_data_export(
  p_export_type text,
  p_filters jsonb,
  p_record_count integer
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_audit_id uuid;
  v_key text;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only active Super Admins can export student data'
      using errcode = '42501';
  end if;

  if p_export_type is null
    or p_export_type not in ('students', 'results', 'reports')
  then
    raise exception 'Unsupported student data export type'
      using errcode = '22023';
  end if;

  if p_record_count is null or p_record_count < 0 or p_record_count > 10000 then
    raise exception 'Student data export record count is outside the allowed limit'
      using errcode = '22023';
  end if;

  if p_filters is null or jsonb_typeof(p_filters) <> 'object' then
    raise exception 'Export filters must be a JSON object'
      using errcode = '22023';
  end if;

  for v_key in select jsonb_object_keys(p_filters)
  loop
    if (
      p_export_type = 'students'
      and v_key not in ('search_applied', 'college_id', 'status')
    ) or (
      p_export_type = 'results'
      and v_key not in (
        'search_applied', 'college_id', 'test_id', 'date_from', 'date_to', 'status'
      )
    ) or (
      p_export_type = 'reports'
      and v_key not in (
        'college_id', 'test_id', 'date_from', 'date_to', 'status', 'department_applied'
      )
    ) then
      raise exception 'Unsupported export filter metadata'
        using errcode = '22023';
    end if;
  end loop;

  if not p_filters ? 'status'
    or jsonb_typeof(p_filters -> 'status') <> 'string'
  then
    raise exception 'Export status filter metadata is required'
      using errcode = '22023';
  end if;

  if (p_export_type = 'students'
    and (p_filters ->> 'status') not in ('all', 'active', 'inactive'))
    or (p_export_type in ('results', 'reports')
      and (p_filters ->> 'status') not in (
        'all', 'pending', 'approved', 'rejected', 'published'
      ))
  then
    raise exception 'Invalid status filter metadata'
      using errcode = '22023';
  end if;

  if p_export_type in ('students', 'results')
    and not p_filters ? 'search_applied'
  then
    raise exception 'Export search filter metadata is required'
      using errcode = '22023';
  end if;

  if p_export_type = 'reports'
    and not p_filters ? 'department_applied'
  then
    raise exception 'Export department filter metadata is required'
      using errcode = '22023';
  end if;

  if p_filters ? 'search_applied'
    and jsonb_typeof(p_filters -> 'search_applied') <> 'boolean'
  then
    raise exception 'Invalid search filter metadata'
      using errcode = '22023';
  end if;

  if p_filters ? 'department_applied'
    and jsonb_typeof(p_filters -> 'department_applied') <> 'boolean'
  then
    raise exception 'Invalid department filter metadata'
      using errcode = '22023';
  end if;

  if p_filters ? 'college_id'
    and (p_filters ->> 'college_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then
    raise exception 'Invalid college filter metadata'
      using errcode = '22023';
  end if;

  if p_filters ? 'test_id'
    and (p_filters ->> 'test_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then
    raise exception 'Invalid test filter metadata'
      using errcode = '22023';
  end if;

  if p_filters ? 'date_from'
    and (p_filters ->> 'date_from') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  then
    raise exception 'Invalid start date filter metadata'
      using errcode = '22023';
  end if;

  if p_filters ? 'date_to'
    and (p_filters ->> 'date_to') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  then
    raise exception 'Invalid end date filter metadata'
      using errcode = '22023';
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata,
    created_at
  )
  values (
    auth.uid(),
    case p_export_type
      when 'students' then 'student_records_exported'
      when 'results' then 'student_results_exported'
      else 'student_analytics_exported'
    end,
    case p_export_type
      when 'students' then 'student_export'
      when 'results' then 'result_export'
      else 'student_analytics_export'
    end,
    null,
    jsonb_build_object(
      'export_type', p_export_type,
      'filters', p_filters,
      'record_count', p_record_count,
      'exported_at', v_now
    ),
    v_now
  )
  returning id into v_audit_id;

  return v_audit_id;
end;
$$;

revoke all on function public.audit_student_data_export(text, jsonb, integer)
  from public, anon;
grant execute on function public.audit_student_data_export(text, jsonb, integer)
  to authenticated;
