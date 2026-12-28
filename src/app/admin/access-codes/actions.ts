"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  accessCodeIdSchema,
  accessCodeInputSchema,
  type FormActionState,
  type MutationResult,
} from "@/lib/validations/college-management";

export async function generateAccessCodeAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const { supabase } = await requireProfile("super_admin");
  const parsed = accessCodeInputSchema.safeParse({
    collegeId: formData.get("collegeId"),
    expiresAt: formData.get("expiresAt"),
    maxUses: formData.get("maxUses"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Review the access-code settings.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data: college, error: collegeError } = await supabase
    .from("colleges")
    .select("id, is_active")
    .eq("id", parsed.data.collegeId)
    .maybeSingle();

  if (collegeError) {
    console.error("Failed to validate access-code college", collegeError);
    return {
      status: "error",
      message: "The selected college could not be verified.",
    };
  }
  if (!college || !college.is_active) {
    return {
      status: "error",
      message: "Choose an active college before generating a code.",
    };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = `SK-${randomBytes(12).toString("hex").toUpperCase()}`;
    const { error } = await supabase.from("access_codes").insert({
      college_id: parsed.data.collegeId,
      code,
      expires_at: parsed.data.expiresAt,
      max_uses: parsed.data.maxUses ?? null,
    });

    if (!error) {
      revalidatePath("/admin/access-codes");
      revalidatePath(`/admin/colleges/${parsed.data.collegeId}`);
      return {
        status: "success",
        message: "Access code generated successfully.",
        accessCode: code,
      };
    }

    if (error.code !== "23505") {
      console.error("Failed to generate access code", error);
      return {
        status: "error",
        message: "The access code could not be generated. Please try again.",
      };
    }
  }

  return {
    status: "error",
    message: "A unique access code could not be generated. Please try again.",
  };
}

export async function toggleAccessCodeStatusAction(
  accessCodeId: string,
): Promise<MutationResult> {
  const parsedId = accessCodeIdSchema.safeParse(accessCodeId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid access code ID." };
  }

  const { supabase } = await requireProfile("super_admin");
  const { data: accessCode, error: readError } = await supabase
    .from("access_codes")
    .select("college_id, is_active")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (readError) {
    console.error("Failed to read access-code status", readError);
    return { success: false, message: "Access-code status could not be loaded." };
  }
  if (!accessCode) {
    return { success: false, message: "Access code not found." };
  }

  const { error } = await supabase
    .from("access_codes")
    .update({ is_active: !accessCode.is_active })
    .eq("id", parsedId.data);

  if (error) {
    console.error("Failed to change access-code status", error);
    return { success: false, message: "Access-code status could not be changed." };
  }

  revalidatePath("/admin/access-codes");
  revalidatePath(`/admin/colleges/${accessCode.college_id}`);
  return {
    success: true,
    message: accessCode.is_active ? "Access code deactivated." : "Access code activated.",
  };
}
