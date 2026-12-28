import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import { importQuestionsSchema } from "@/lib/validations/questions";
import { z } from "zod";

export const runtime = "nodejs";
const MAX_COMMIT_BYTES = 10 * 1024 * 1024;
const importCommitSchema = z
  .object({
    questions: importQuestionsSchema,
    totalRows: z.number().int().min(50).max(500),
  })
  .refine(({ questions, totalRows }) => questions.length <= totalRows);

export async function POST(request: Request) {
  const { supabase } = await requireProfile("super_admin");
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_COMMIT_BYTES) {
    return Response.json(
      { message: "The import preview is too large to save." },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { message: "The import preview is invalid. Upload the workbook again." },
      { status: 400 },
    );
  }

  const parsed = importCommitSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { message: "One or more questions failed validation. Preview the workbook again." },
      { status: 400 },
    );
  }

  const { error } = await supabase.rpc("save_question_bank_batch", {
    p_questions: parsed.data.questions,
  });
  if (error) {
    console.error("Question import save failed", { code: error.code });
    return Response.json(
      {
        message:
          error.code === "23505"
            ? "A question became a duplicate after preview. Review the workbook and try again. No questions from this import were retained."
            : "Questions could not be saved. No questions from this import were retained.",
      },
      { status: error.code === "23505" ? 409 : 400 },
    );
  }

  revalidatePath("/admin/questions");
  return Response.json({
    success: true,
    importedCount: parsed.data.questions.length,
    message: `${parsed.data.questions.length} questions imported successfully.`,
  });
}
