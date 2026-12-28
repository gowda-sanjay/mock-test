create table public.platform_settings (
  id smallint primary key default 1 check (id = 1),
  institute_name text not null default 'SynSphere Technologies Pvt Ltd',
  platform_name text not null default 'SynSphere-SynKode Assessment Portal',
  logo_path text,
  contact_email text,
  contact_number text,
  website_url text,
  tagline text not null default 'Assess. Analyze. Achieve.',
  brand_navy text not null default '#0A1F44',
  brand_blue text not null default '#3B82F6',
  brand_cyan text not null default '#06B6D4',
  background_color text not null default '#FAFAFA',
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

create policy "super admins manage platform settings"
  on public.platform_settings
  for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

revoke all on public.platform_settings from public, anon;
grant select, insert, update on public.platform_settings to authenticated;

insert into public.platform_settings (id)
values (1)
on conflict (id) do nothing;

create or replace function public.get_public_platform_branding()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'institute_name', institute_name,
    'platform_name', platform_name,
    'logo_path', logo_path,
    'tagline', tagline,
    'brand_navy', brand_navy,
    'brand_blue', brand_blue,
    'brand_cyan', brand_cyan,
    'background_color', background_color
  )
  from public.platform_settings
  where id = 1;
$$;

revoke all on function public.get_public_platform_branding() from public;
grant execute on function public.get_public_platform_branding() to anon, authenticated;

create or replace function public.write_admin_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_record jsonb;
  v_entity_id uuid;
  v_entity_type text;
  v_action text;
  v_changed_fields text[];
  v_metadata jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    v_old := to_jsonb(old);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := to_jsonb(new);
  end if;
  v_record := coalesce(v_new, v_old);

  if tg_table_name = 'profiles'
    and coalesce(v_record ->> 'role', 'student') <> 'student'
  then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_table_name = 'access_codes'
    and tg_op = 'UPDATE'
    and not public.is_super_admin()
  then
    return new;
  end if;

  select coalesce(array_agg(field_name order by field_name), array[]::text[])
  into v_changed_fields
  from jsonb_object_keys(coalesce(v_new, v_old, '{}'::jsonb)) as keys(field_name)
  where field_name not in ('id', 'created_at', 'updated_at', 'updated_by')
    and (tg_op <> 'UPDATE' or v_new -> field_name is distinct from v_old -> field_name);

  v_entity_type := case tg_table_name
    when 'profiles' then 'student'
    when 'colleges' then 'college'
    when 'access_codes' then 'access_code'
    when 'questions' then 'question'
    when 'question_options' then 'question'
    when 'tests' then 'test'
    when 'platform_settings' then 'platform_settings'
    else tg_table_name
  end;
  v_entity_id := case
    when tg_table_name = 'platform_settings' then null
    when tg_table_name = 'question_options'
      then coalesce(v_new ->> 'question_id', v_old ->> 'question_id')::uuid
    else coalesce(v_new ->> 'id', v_old ->> 'id')::uuid
  end;

  if tg_table_name = 'profiles' then
    v_action := case tg_op
      when 'INSERT' then 'student_created'
      when 'UPDATE' then 'student_updated'
      else 'student_deleted'
    end;
  elsif tg_table_name = 'colleges' then
    v_action := case
      when tg_op = 'INSERT' then 'college_created'
      when tg_op = 'DELETE' then 'college_deleted'
      when (v_old ->> 'is_active') is distinct from (v_new ->> 'is_active')
        and (v_new ->> 'is_active') = 'false' then 'college_deactivated'
      when (v_old ->> 'is_active') is distinct from (v_new ->> 'is_active')
        and (v_new ->> 'is_active') = 'true' then 'college_activated'
      else 'college_updated'
    end;
  elsif tg_table_name = 'access_codes' then
    v_action := case
      when tg_op = 'INSERT' then 'access_code_generated'
      when tg_op = 'DELETE' then 'access_code_deleted'
      when (v_old ->> 'is_active') is distinct from (v_new ->> 'is_active')
        and (v_new ->> 'is_active') = 'false' then 'access_code_deactivated'
      when (v_old ->> 'is_active') is distinct from (v_new ->> 'is_active')
        and (v_new ->> 'is_active') = 'true' then 'access_code_activated'
      else 'access_code_updated'
    end;
  elsif tg_table_name = 'questions' then
    v_action := case tg_op
      when 'INSERT' then 'question_created'
      when 'UPDATE' then 'question_updated'
      else 'question_deleted'
    end;
  elsif tg_table_name = 'question_options' then
    v_action := case tg_op
      when 'INSERT' then 'question_option_created'
      when 'UPDATE' then 'question_option_updated'
      else 'question_option_deleted'
    end;
  elsif tg_table_name = 'tests' then
    v_action := case
      when tg_op = 'INSERT' and (v_new ->> 'status') in ('published', 'scheduled')
        then 'test_published'
      when tg_op = 'INSERT' and (v_new ->> 'status') = 'completed'
        then 'test_completed'
      when tg_op = 'INSERT' then 'test_created'
      when tg_op = 'DELETE' then 'test_deleted'
      when (v_old ->> 'status') is distinct from (v_new ->> 'status')
        and (v_new ->> 'status') in ('published', 'scheduled') then 'test_published'
      when (v_old ->> 'status') is distinct from (v_new ->> 'status')
        and (v_new ->> 'status') = 'completed' then 'test_completed'
      when (v_old ->> 'status') is distinct from (v_new ->> 'status')
        and (v_new ->> 'status') in ('archived', 'inactive') then 'test_deactivated'
      else 'test_updated'
    end;
  elsif tg_table_name = 'platform_settings' then
    v_action := 'platform_settings_updated';
  else
    v_action := lower(tg_table_name) || '_' || lower(tg_op);
  end if;

  v_metadata := jsonb_build_object('changed_fields', to_jsonb(v_changed_fields));
  if tg_table_name = 'access_codes' then
    v_metadata := v_metadata || jsonb_build_object(
      'college_id', coalesce(v_new ->> 'college_id', v_old ->> 'college_id')
    );
  elsif tg_table_name = 'question_options' then
    v_metadata := v_metadata || jsonb_build_object('option_change', true);
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    v_action,
    v_entity_type,
    v_entity_id,
    v_metadata
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.write_admin_audit_log() from public, anon, authenticated;

create trigger audit_student_profile_changes
  after insert or update or delete on public.profiles
  for each row execute function public.write_admin_audit_log();

create trigger audit_college_changes
  after insert or update or delete on public.colleges
  for each row execute function public.write_admin_audit_log();

create trigger audit_access_code_changes
  after insert or update or delete on public.access_codes
  for each row execute function public.write_admin_audit_log();

create trigger audit_question_changes
  after insert or update or delete on public.questions
  for each row execute function public.write_admin_audit_log();

create trigger audit_question_option_changes
  after insert or update or delete on public.question_options
  for each row execute function public.write_admin_audit_log();

create trigger audit_test_changes
  after insert or update or delete on public.tests
  for each row execute function public.write_admin_audit_log();

create trigger audit_platform_settings_changes
  after insert or update or delete on public.platform_settings
  for each row execute function public.write_admin_audit_log();

revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;

do $$
begin
  if to_regclass('storage.buckets') is not null
    and to_regclass('storage.objects') is not null
  then
    insert into storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    values (
      'platform-branding',
      'platform-branding',
      true,
      1048576,
      array['image/png', 'image/jpeg', 'image/webp']
    )
    on conflict (id) do update
      set public = excluded.public,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;

    execute 'drop policy if exists "Public can read platform branding" on storage.objects';
    execute 'drop policy if exists "Super Admins upload platform branding" on storage.objects';
    execute 'drop policy if exists "Super Admins update platform branding" on storage.objects';
    execute 'drop policy if exists "Super Admins delete platform branding" on storage.objects';

    execute $policy$
      create policy "Public can read platform branding"
      on storage.objects for select to public
      using (bucket_id = 'platform-branding')
    $policy$;
    execute $policy$
      create policy "Super Admins upload platform branding"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'platform-branding' and public.is_super_admin())
    $policy$;
    execute $policy$
      create policy "Super Admins update platform branding"
      on storage.objects for update to authenticated
      using (bucket_id = 'platform-branding' and public.is_super_admin())
      with check (bucket_id = 'platform-branding' and public.is_super_admin())
    $policy$;
    execute $policy$
      create policy "Super Admins delete platform branding"
      on storage.objects for delete to authenticated
      using (bucket_id = 'platform-branding' and public.is_super_admin())
    $policy$;
  else
    raise warning 'Supabase Storage is unavailable; logo upload will not work until Storage is enabled.';
  end if;
end;
$$;
