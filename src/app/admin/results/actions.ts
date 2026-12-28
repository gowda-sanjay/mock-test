"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  resultPublicationSchema,
  resultReviewSchema,
} from "@/lib/validations/results";

export type ResultActionResult = {
  success: boolean;
  message: string;
};

export async function reviewResultAction(
  input: {
    resultId: string;
    decision: "approved" | "rejected";
    administrativeNotes: string;
  },
): Promise<ResultActionResult> {
  const { supabase } = await requireProfile("super_admin");
  const parsed = resultReviewSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Review details are invalid. Check the administrator remarks.",
    };
  }

  const { data, error } = await supabase.rpc("admin_review_result", {
    p_result_id: parsed.data.resultId,
    p_decision: parsed.data.decision,
    p_administrative_notes: parsed.data.administrativeNotes,
  });
  if (error) {
    console.error("Result review failed", { code: error.code });
    return {
      success: false,
      message:
        error.code === "55000"
          ? "This result is no longer pending review."
          : error.code === "P0002"
            ? "The result was not found."
            : "The result could not be reviewed. Please retry.",
    };
  }
  if (data !== parsed.data.decision) {
    return {
      success: false,
      message: "The result review response was invalid. Please retry.",
    };
  }

  revalidateResultRoutes(parsed.data.resultId);
  return {
    success: true,
    message:
      parsed.data.decision === "approved"
        ? "Result approved. It has not been published to the student."
        : "Result rejected. It has not been published to the student.",
  };
}

export async function publishResultAction(
  input: { resultId: string },
): Promise<ResultActionResult> {
  const { supabase } = await requireProfile("super_admin");
  const parsed = resultPublicationSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "Invalid result ID." };
  }

  const { data, error } = await supabase.rpc("admin_publish_result", {
    p_result_id: parsed.data.resultId,
  });
  if (error) {
    console.error("Result publication failed", { code: error.code });
    return {
      success: false,
      message:
        error.code === "55000"
          ? "Only approved results can be published."
          : error.code === "P0002"
            ? "The result was not found."
            : "The result could not be published. Please retry.",
    };
  }
  if (data !== "published" && data !== "already_published") {
    return {
      success: false,
      message: "The publication response was invalid. Please retry.",
    };
  }

  revalidateResultRoutes(parsed.data.resultId);
  return {
    success: true,
    message:
      data === "already_published"
        ? "This result was already published."
        : "Result published to the student.",
  };
}

function revalidateResultRoutes(resultId: string) {
  revalidatePath("/admin/results");
  revalidatePath(`/admin/results/${resultId}`);
  revalidatePath("/student/results");
  revalidatePath("/student/dashboard");
}
