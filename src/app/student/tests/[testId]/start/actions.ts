"use server";

import { z } from "zod";
import { requireProfile } from "@/lib/auth/require-profile";
import { accessCodeSchema } from "@/lib/validations/auth";

export type CodeVerificationResult = {
  success: boolean;
  message: string;
};

export type StartAttemptResult = CodeVerificationResult & {
  started?: boolean;
  attemptId?: string;
};

const testIdSchema = z.uuid();

function verificationMessage(outcome: string | null) {
  switch (outcome) {
    case "valid":
      return {
        success: true,
        message: "Code verified. You can now start the assessment.",
      };
    case "test_unavailable":
      return {
        success: false,
        message: "This assessment is unavailable to your account or outside its schedule.",
      };
    case "attempts_exhausted":
      return {
        success: false,
        message: "You have used all attempts allowed for this assessment.",
      };
    case "unauthorized":
      return {
        success: false,
        message: "Your student account is not active. Contact your administrator.",
      };
    default:
      return {
        success: false,
        message: "This code is invalid or no longer available for this assessment.",
      };
  }
}

export async function verifyTestAccessCode(
  testId: string,
  rawCode: string,
): Promise<CodeVerificationResult> {
  const parsedTestId = testIdSchema.safeParse(testId);
  const parsedCode = accessCodeSchema.safeParse({ accessCode: rawCode });
  if (!parsedTestId.success || !parsedCode.success) {
    return {
      success: false,
      message: "Enter a valid college access code.",
    };
  }

  const { profile, supabase } = await requireProfile("student");
  if (!profile.is_active) {
    return {
      success: false,
      message: "Your student account is not active. Contact your administrator.",
    };
  }

  const { data, error } = await supabase.rpc("validate_test_access_code", {
    p_test_id: parsedTestId.data,
    p_code: parsedCode.data.accessCode,
  });

  if (error) {
    console.error("Test access-code verification failed", { code: error.code });
    return {
      success: false,
      message: "The code could not be verified right now. Please try again.",
    };
  }

  return verificationMessage(typeof data === "string" ? data : null);
}

function isAttemptResult(
  value: unknown,
): value is Array<{ outcome: string; attempt_id: string | null }> {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    typeof value[0] === "object" &&
    value[0] !== null &&
    typeof value[0].outcome === "string" &&
    (typeof value[0].attempt_id === "string" || value[0].attempt_id === null)
  );
}

export async function startTestWithAccessCode(
  testId: string,
  rawCode: string,
): Promise<StartAttemptResult> {
  const parsedTestId = testIdSchema.safeParse(testId);
  const parsedCode = accessCodeSchema.safeParse({ accessCode: rawCode });
  if (!parsedTestId.success || !parsedCode.success) {
    return {
      success: false,
      message: "Enter a valid college access code.",
    };
  }

  const { profile, supabase } = await requireProfile("student");
  if (!profile.is_active) {
    return {
      success: false,
      message: "Your student account is not active. Contact your administrator.",
    };
  }

  const { data, error } = await supabase.rpc("start_test_with_access_code", {
    p_test_id: parsedTestId.data,
    p_code: parsedCode.data.accessCode,
  });

  if (error) {
    console.error("Test attempt could not be started", { code: error.code });
    return {
      success: false,
      message: "The assessment could not be started. Please try again.",
    };
  }

  if (!isAttemptResult(data)) {
    console.error("Test attempt start returned an invalid response");
    return {
      success: false,
      message: "The assessment could not be started. Please try again.",
    };
  }

  if (data[0].outcome === "started" || data[0].outcome === "in_progress") {
    const parsedAttemptId = testIdSchema.safeParse(data[0].attempt_id);
    if (!parsedAttemptId.success) {
      console.error("Test attempt start returned an invalid attempt ID");
      return {
        success: false,
        message: "The assessment could not be started. Please try again.",
      };
    }
    return {
      success: true,
      started: true,
      attemptId: parsedAttemptId.data,
      message:
        data[0].outcome === "in_progress"
          ? "Your existing assessment attempt is still in progress."
          : "Your assessment attempt has started.",
    };
  }

  return verificationMessage(data[0].outcome);
}
