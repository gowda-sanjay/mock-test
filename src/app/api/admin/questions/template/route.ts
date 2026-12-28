import { requireProfile } from "@/lib/auth/require-profile";
import { createQuestionTemplate } from "@/lib/questions/excel";

export const runtime = "nodejs";

export async function GET() {
  await requireProfile("super_admin");
  const workbook = await createQuestionTemplate();

  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="synkode-question-template.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
