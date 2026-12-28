create policy "students read their own college"
  on public.colleges
  for select
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'student'
        and p.college_id = colleges.id
    )
  );

create policy "students read tests from their own attempts"
  on public.tests
  for select
  using (
    exists (
      select 1
      from public.test_attempts a
      where a.test_id = tests.id
        and a.student_id = auth.uid()
    )
  );
