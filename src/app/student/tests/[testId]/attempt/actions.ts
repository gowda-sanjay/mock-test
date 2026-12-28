"use server";

import { z } from "zod";
import { requireProfile } from "@/lib/auth/require-profile";

const answerSchema = z.object({
  question_id: z.uuid(),
  selected_option_id: z.uuid().nullable(),
  marked_for_review: z.boolean(),
});

const saveAnswerSchema = z.object({
  attemptId: z.uuid(),
  questionId: z.uuid(),
  selectedOptionId: z.uuid().nullable(),
  markedForReview: z.boolean(),
});

const submitSchema = z.object({
  attemptId: z.uuid(),
  reason: z.enum(["manual", "time_expired", "fullscreen_exit"]),
  answers: z.array(answerSchema).max(500),
});

export type SaveAnswerResult =
  | { outcome: "saved" }
  | { outcome: "expired" | "submitted" }
  | { outcome: "error"; message: string };

export type SubmitExamResult = {
  success: boolean;
  outcome: string;
  message: string;
  submittedAt?: string;
  reason?: string;
};

export async function saveExamAnswer(
  input: z.input<typeof saveAnswerSchema>,
): Promise<SaveAnswerResult> {
  const parsed = saveAnswerSchema.safeParse(input);
  if (!parsed.success) {
    return { outcome: "error", message: "This answer could not be saved." };
  }

  const { supabase } = await requireProfile("student");
  const { data, error } = await supabase.rpc("save_student_exam_answer", {
    p_attempt_id: parsed.data.attemptId,
    p_question_id: parsed.data.questionId,
    p_selected_option_id: parsed.data.selectedOptionId,
    p_marked_for_review: parsed.data.markedForReview,
  });

  if (error) {
    console.error("Exam answer save failed", { code: error.code });
    return {
      outcome: "error",
      message: "Unable to save. Retrying...",
    };
  }

  if (data === "saved") return { outcome: "saved" };
  if (data === "expired" || data === "submitted") return { outcome: data };
  console.error("Exam answer save was rejected", { outcome: data });
  return {
    outcome: "error",
    message:
      data === "invalid_option" || data === "invalid_question"
        ? "This answer is no longer valid. Refresh the examination and retry."
        : "Unable to save. Retrying...",
  };
}

function isSubmissionRow(
  value: unknown,
): value is Array<{
  outcome: string;
  submitted_at: string | null;
  submission_reason: string | null;
}> {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    typeof value[0] === "object" &&
    value[0] !== null &&
    typeof value[0].outcome === "string" &&
    (typeof value[0].submitted_at === "string" ||
      value[0].submitted_at === null) &&
    (typeof value[0].submission_reason === "string" ||
      value[0].submission_reason === null)
  );
}

export async function submitExamAttempt(
  input: z.input<typeof submitSchema>,
): Promise<SubmitExamResult> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      outcome: "invalid",
      message: "The examination submission data is invalid.",
    };
  }

  const { supabase } = await requireProfile("student");
  const { data, error } = await supabase.rpc(
    "submit_student_exam_attempt",
    {
      p_attempt_id: parsed.data.attemptId,
      p_reason: parsed.data.reason,
      p_answers: parsed.data.answers,
    },
  );

  if (error) {
    console.error("Exam submission failed", { code: error.code });
    return {
      success: false,
      outcome: "error",
      message:
        "Your submission is pending. Keep this page open and retry; your saved answers are preserved.",
    };
  }

  if (!isSubmissionRow(data)) {
    console.error("Exam submission returned an invalid response");
    return {
      success: false,
      outcome: "error",
      message:
        "Your submission is pending. Keep this page open and retry; your saved answers are preserved.",
    };
  }

  const row = data[0];
  if (row.outcome === "submitted" || row.outcome === "already_submitted") {
    return {
      success: true,
      outcome: row.outcome,
      message: "The examination was submitted successfully.",
      submittedAt: row.submitted_at ?? undefined,
      reason: row.submission_reason ?? undefined,
    };
  }
  if (row.outcome === "not_expired") {
    return {
      success: false,
      outcome: row.outcome,
      message:
        "The server has not reached the examination deadline yet. Your attempt remains active.",
    };
  }

  return {
    success: false,
    outcome: row.outcome,
    message:
      "The attempt could not be submitted. Refresh the page or contact your administrator.",
  };
}
