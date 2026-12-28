create or replace function public.update_student_profile(
  p_student_id uuid,
  p_full_name text,
  p_contact_number text,
  p_college_id uuid,
  p_qualification text,
  p_department text,
  p_semester text,
  p_cgpa numeric,
  p_address text,
  p_gender text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can update student profiles'
      using errcode = '42501';
  end if;

  if p_student_id is null
    or p_full_name is null
    or length(trim(p_full_name)) < 2
    or length(trim(p_full_name)) > 120
    or (
      p_contact_number is not null
      and p_contact_number !~ '^[6-9][0-9]{9}$'
    )
    or (p_qualification is not null and length(trim(p_qualification)) > 100)
    or (p_department is not null and length(trim(p_department)) > 100)
    or (p_semester is not null and length(trim(p_semester)) > 30)
    or (
      p_cgpa is not null
      and (p_cgpa < 0 or p_cgpa > 10 or p_cgpa <> round(p_cgpa, 2))
    )
    or (p_address is not null and length(trim(p_address)) > 500)
    or (p_gender is not null and length(trim(p_gender)) > 40)
  then
    raise exception 'Student profile details are invalid'
      using errcode = '22023';
  end if;

  update public.profiles
  set full_name = trim(p_full_name),
      contact_number = nullif(trim(p_contact_number), ''),
      college_id = p_college_id,
      qualification = nullif(trim(p_qualification), ''),
      department = nullif(trim(p_department), ''),
      semester = nullif(trim(p_semester), ''),
      cgpa = p_cgpa,
      address = nullif(trim(p_address), ''),
      gender = nullif(trim(p_gender), ''),
      updated_at = now()
  where id = p_student_id
    and role = 'student';

  return found;
end;
$$;

revoke all on function public.update_student_profile(
  uuid, text, text, uuid, text, text, text, numeric, text, text
) from public, anon;
grant execute on function public.update_student_profile(
  uuid, text, text, uuid, text, text, text, numeric, text, text
) to authenticated;
