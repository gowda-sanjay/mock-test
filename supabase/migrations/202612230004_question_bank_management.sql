create or replace function public.save_question_bank_batch(p_questions jsonb)
returns uuid[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_question_id uuid;
  v_question_ids uuid[] := array[]::uuid[];
  v_option_count integer;
  v_correct_count integer;
  v_order_count integer;
  v_question_text text;
  v_category text;
  v_difficulty text;
  v_marks numeric(7,2);
  v_negative_marks numeric(7,2);
  v_explanation text;
  v_is_active boolean;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only Super Admins can manage questions'
      using errcode = '42501';
  end if;

  if jsonb_typeof(p_questions) is distinct from 'array' then
    raise exception 'Question batch must be an array'
      using errcode = '22023';
  end if;
  if jsonb_array_length(p_questions) < 1
    or jsonb_array_length(p_questions) > 500
  then
    raise exception 'Question batch must contain between 1 and 500 questions'
      using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_questions)
  loop
    v_question_text := nullif(trim(v_item ->> 'question_text'), '');
    v_category := v_item ->> 'category';
    v_difficulty := v_item ->> 'difficulty';
    v_marks := (v_item ->> 'marks')::numeric;
    v_negative_marks := (v_item ->> 'negative_marks')::numeric;
    v_explanation := nullif(trim(v_item ->> 'explanation'), '');
    v_is_active := coalesce((v_item ->> 'is_active')::boolean, true);

    if v_question_text is null
      or length(v_question_text) > 5000
      or v_category is null
      or v_category not in (
        'Quantitative Aptitude',
        'Logical Reasoning',
        'Verbal Ability',
        'Numerical Ability',
        'Technical Knowledge',
        'General Knowledge',
        'Data Interpretation'
      )
      or v_difficulty is null
      or v_difficulty not in ('easy', 'medium', 'hard')
      or v_marks is null
      or v_marks <= 0
      or v_negative_marks is null
      or v_negative_marks < 0
      or jsonb_typeof(v_item -> 'options') is distinct from 'array'
    then
      raise exception 'Question data is invalid'
        using errcode = '22023';
    end if;

    select
      count(*)::integer,
      count(*) filter (
        where coalesce((option_value ->> 'is_correct')::boolean, false)
      )::integer,
      count(distinct (option_value ->> 'option_order')::integer)::integer
    into v_option_count, v_correct_count, v_order_count
    from jsonb_array_elements(v_item -> 'options') as option_row(option_value);

    if v_option_count < 4
      or v_correct_count <> 1
      or v_order_count <> v_option_count
      or exists (
        select 1
        from jsonb_array_elements(v_item -> 'options') with ordinality
          as option_row(option_value, position)
        where nullif(trim(option_value ->> 'option_text'), '') is null
          or length(option_value ->> 'option_text') > 2000
          or (option_value ->> 'option_order')::integer <> position
      )
    then
      raise exception 'Question options are invalid'
        using errcode = '22023';
    end if;

    v_question_id := nullif(v_item ->> 'id', '')::uuid;

    if v_question_id is null then
      insert into public.questions (
        question_text,
        category,
        difficulty,
        marks,
        negative_marks,
        explanation,
        is_active,
        created_by
      )
      values (
        v_question_text,
        v_category,
        v_difficulty,
        v_marks,
        v_negative_marks,
        v_explanation,
        v_is_active,
        auth.uid()
      )
      returning id into v_question_id;
    else
      update public.questions
      set question_text = v_question_text,
          category = v_category,
          difficulty = v_difficulty,
          marks = v_marks,
          negative_marks = v_negative_marks,
          explanation = v_explanation,
          is_active = v_is_active,
          updated_at = now()
      where id = v_question_id
      returning id into v_question_id;

      if not found then
        raise exception 'Question not found'
          using errcode = 'P0002';
      end if;
    end if;

    delete from public.question_options
    where question_id = v_question_id;

    insert into public.question_options (
      question_id,
      option_text,
      is_correct,
      option_order
    )
    select
      v_question_id,
      option_value ->> 'option_text',
      (option_value ->> 'is_correct')::boolean,
      (option_value ->> 'option_order')::integer
    from jsonb_array_elements(v_item -> 'options') as option_row(option_value);

    v_question_ids := array_append(v_question_ids, v_question_id);
  end loop;

  return v_question_ids;
end;
$$;

revoke all on function public.save_question_bank_batch(jsonb) from public, anon;
grant execute on function public.save_question_bank_batch(jsonb) to authenticated;
