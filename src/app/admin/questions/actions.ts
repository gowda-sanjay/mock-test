"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  questionIdSchema,
  questionSchema,
} from "@/lib/validations/questions";

export type QuestionActionResult = {
  success: boolean;
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

function formText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function formNumber(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" && value.trim() !== ""
    ? Number(value)
    : Number.NaN;
}

export async function saveQuestionAction(
  formData: FormData,
): Promise<QuestionActionResult> {
  const { supabase } = await requireProfile("super_admin");
  const options = formData
    .getAll("optionText")
    .map((value) => (typeof value === "string" ? value : ""));
  const correctOption = formNumber(formData, "correctOption");
  const parsed = questionSchema.safeParse({
    id: formText(formData, "id"),
    question_text: formText(formData, "questionText"),
    category: formText(formData, "category"),
    difficulty: formText(formData, "difficulty"),
    marks: formNumber(formData, "marks"),
    negative_marks: formNumber(formData, "negativeMarks"),
    explanation: formText(formData, "explanation"),
    is_active: formData.get("isActive") === "on",
    options: options.map((option_text, index) => ({
      option_text,
      is_correct: correctOption === index + 1,
      option_order: index + 1,
    })),
  });

  if (!parsed.success) {
    return {
      success: false,
      message: "Review the question details and answer options.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { error } = await supabase.rpc("save_question_bank_batch", {
    p_questions: [parsed.data],
  });

  if (error) {
    console.error("Question could not be saved", { code: error.code });
    return {
      success: false,
      message:
        error.code === "23505"
          ? "A question with matching text already exists."
          : "The question could not be saved. Please try again.",
    };
  }

  revalidatePath("/admin/questions");
  return {
    success: true,
    message: parsed.data.id
      ? "Question updated successfully."
      : "Question added successfully.",
  };
}

export async function deleteQuestionAction(
  questionId: string,
): Promise<QuestionActionResult> {
  const { supabase } = await requireProfile("super_admin");
  const parsedId = questionIdSchema.safeParse(questionId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid question ID." };
  }

  const { data, error } = await supabase.rpc("delete_question_bank_item", {
    p_question_id: parsedId.data,
  });

  if (error) {
    console.error("Question deletion failed", { code: error.code });
    return {
      success: false,
      message:
        error.code === "23503"
          ? "This question is assigned to a test and cannot be deleted. Deactivate it instead."
          : "The question could not be deleted. Please try again.",
    };
  }
  if (data !== true) {
    return {
      success: false,
      message: "Question not found or you do not have permission to delete it.",
    };
  }

  revalidatePath("/admin/questions");
  return { success: true, message: "Question deleted successfully." };
}
