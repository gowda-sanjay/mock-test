import { requireProfile } from "@/lib/auth/require-profile";
import {
  normalizeQuestionText,
  parseQuestionWorkbook,
} from "@/lib/questions/excel";
import { z } from "zod";

export const runtime = "nodejs";

const MAX_WORKBOOK_BYTES = 10 * 1024 * 1024;
const duplicateRowsSchema = z.array(
  z.object({ normalized_text: z.string() }),
);

export async function POST(request: Request) {
  const { supabase } = await requireProfile("super_admin");

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return Response.json(
      { message: "Upload an .xlsx workbook to preview." },
      { status: 400 },
    );
  }

  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx")) {
    return Response.json(
      { message: "Select a valid .xlsx workbook." },
      { status: 400 },
    );
  }
  if (file.size === 0 || file.size > MAX_WORKBOOK_BYTES) {
    return Response.json(
      { message: "The workbook must be non-empty and no larger than 10 MB." },
      { status: 400 },
    );
  }

  try {
    const preview = await parseQuestionWorkbook(await file.arrayBuffer());

    if (!preview.rows.length) {
      return Response.json(preview, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    const { data: duplicates, error: duplicateQueryError } = await supabase.rpc(
      "find_question_text_duplicates",
      {
        p_question_texts: preview.rows.map(({ question }) => question.question_text),
      },
    );
    if (duplicateQueryError) {
      console.error("Question duplicate check failed", {
        code: duplicateQueryError.code,
      });
      return Response.json(
        { message: "Question duplicates could not be checked. Apply the latest question-bank migration and retry." },
        { status: 503 },
      );
    }

    const parsedDuplicates = duplicateRowsSchema.safeParse(duplicates ?? []);
    if (!parsedDuplicates.success) {
      console.error("Question duplicate check returned an invalid response");
      return Response.json(
        { message: "Question duplicates could not be checked. Retry the preview." },
        { status: 503 },
      );
    }

    const duplicateTexts = new Set(
      parsedDuplicates.data.map(({ normalized_text }) => normalized_text),
    );
    const questions: typeof preview.questions = [];
    const rows: typeof preview.rows = [];
    const errors = [...preview.errors];

    for (const row of preview.rows) {
      if (duplicateTexts.has(normalizeQuestionText(row.question.question_text))) {
        errors.push({
          rowNumber: row.rowNumber,
          messages: ["This question already exists in the question bank."],
        });
      } else {
        questions.push(row.question);
        rows.push(row);
      }
    }

    return Response.json(
      { ...preview, questions, rows, errors },
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch {
    console.error("Question workbook could not be parsed");
    return Response.json(
      { message: "The workbook could not be read. Use a valid .xlsx file." },
      { status: 400 },
    );
  }
}
