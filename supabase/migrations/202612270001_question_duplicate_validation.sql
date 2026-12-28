create or replace function public.find_question_text_duplicates(
  p_question_texts text[]
)
returns table(normalized_text text)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can check question duplicates'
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

create or replace function public.prevent_duplicate_question_text()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_normalized_text text := lower(
    regexp_replace(
      regexp_replace(new.question_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
      '[[:space:]]+',
      ' ',
      'g'
    )
  );
begin
  perform pg_advisory_xact_lock(hashtextextended(v_normalized_text, 0));

  if exists (
    select 1
    from public.questions q
    where q.id is distinct from new.id
      and lower(
        regexp_replace(
          regexp_replace(q.question_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
          '[[:space:]]+',
          ' ',
          'g'
        )
      ) = v_normalized_text
  ) then
    raise exception 'A question with matching text already exists'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_duplicate_question_text on public.questions;
create trigger prevent_duplicate_question_text
  before insert or update of question_text on public.questions
  for each row execute function public.prevent_duplicate_question_text();
