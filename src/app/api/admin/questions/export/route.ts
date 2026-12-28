import { requireProfile } from "@/lib/auth/require-profile";
import {
  createQuestionExport,
  type ExcelQuestionRow,
} from "@/lib/questions/excel";

export const runtime = "nodejs";

const PAGE_SIZE = 500;

export async function GET() {
  const { supabase } = await requireProfile("super_admin");
  const questions: ExcelQuestionRow[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("admin_questions")
      .select(
        "id, question_text, category, difficulty, marks, negative_marks, explanation, is_active",
      )
      .order("created_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error("Question export query failed", { code: error.code });
      return Response.json(
        { message: "Questions could not be exported. Please try again." },
        { status: 500 },
      );
    }

    const rows = data ?? [];
    const questionIds = rows.map((question) => question.id);
    const { data: options, error: optionsError } = questionIds.length
      ? await supabase
          .from("admin_question_options")
          .select("question_id, option_text, is_correct, option_order")
          .in("question_id", questionIds)
          .order("option_order", { ascending: true })
      : { data: [], error: null };
    if (optionsError) {
      console.error("Question export options query failed", {
        code: optionsError.code,
      });
      return Response.json(
        { message: "Question answer options could not be exported. Please try again." },
        { status: 500 },
      );
    }

    const optionsByQuestion = new Map<
      string,
      Array<{ option_text: string; is_correct: boolean; option_order: number }>
    >();
    for (const option of options ?? []) {
      const questionOptions = optionsByQuestion.get(option.question_id) ?? [];
      questionOptions.push(option);
      optionsByQuestion.set(option.question_id, questionOptions);
    }

    questions.push(
      ...rows.map((question) => ({
        question_text: question.question_text,
        category: question.category,
        difficulty: question.difficulty,
        marks: question.marks,
        negative_marks: question.negative_marks,
        explanation: question.explanation,
        is_active: question.is_active,
        options: [...(optionsByQuestion.get(question.id) ?? [])]
          .sort((left, right) => left.option_order - right.option_order)
          .map((option) => ({
            option_text: option.option_text,
            is_correct: option.is_correct,
            option_order: option.option_order,
          })),
      })),
    );

    if (rows.length < PAGE_SIZE) break;
  }

  try {
    const workbook = await createQuestionExport(questions);
    return new Response(new Uint8Array(workbook), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="synkode-question-bank.xlsx"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    console.error("Excel question export could not be generated");
    return Response.json(
      { message: "The Excel export could not be generated. Please try again." },
      { status: 500 },
    );
  }
}
