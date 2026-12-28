"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  collegeIdSchema,
  collegeInputSchema,
  type FormActionState,
  type MutationResult,
} from "@/lib/validations/college-management";

export async function saveCollegeAction(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const { supabase } = await requireProfile("super_admin");

  const parsed = collegeInputSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    code: formData.get("code"),
    address: formData.get("address"),
    contactEmail: formData.get("contactEmail"),
    contactPhone: formData.get("contactPhone"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Review the highlighted college details.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const values = {
    name: parsed.data.name,
    code: parsed.data.code,
    address: parsed.data.address ?? null,
    contact_email: parsed.data.contactEmail ?? null,
    contact_phone: parsed.data.contactPhone ?? null,
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("colleges")
      .update(values)
      .eq("id", parsed.data.id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Failed to update college", error);
      return {
        status: "error",
        message:
          error.code === "23505"
            ? "That college code is already in use."
            : "The college could not be updated. Please try again.",
      };
    }
    if (!data) {
      return {
        status: "error",
        message: "College not found or you do not have permission to update it.",
      };
    }

    revalidatePath("/admin/colleges");
    revalidatePath(`/admin/colleges/${data.id}`);
    return { status: "success", message: "College details updated." };
  }

  const { data, error } = await supabase
    .from("colleges")
    .insert(values)
    .select("id")
    .single();

  if (error) {
    console.error("Failed to create college", error);
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "That college code is already in use."
          : "The college could not be created. Please try again.",
    };
  }

  revalidatePath("/admin/colleges");
  revalidatePath(`/admin/colleges/${data.id}`);
  return { status: "success", message: "College added successfully." };
}

export async function toggleCollegeStatusAction(
  collegeId: string,
): Promise<MutationResult> {
  const parsedId = collegeIdSchema.safeParse(collegeId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid college ID." };
  }

  const { supabase } = await requireProfile("super_admin");
  const { data: college, error: readError } = await supabase
    .from("colleges")
    .select("is_active")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (readError) {
    console.error("Failed to read college status", readError);
    return { success: false, message: "College status could not be loaded." };
  }
  if (!college) {
    return { success: false, message: "College not found." };
  }

  const { error } = await supabase
    .from("colleges")
    .update({ is_active: !college.is_active, updated_at: new Date().toISOString() })
    .eq("id", parsedId.data);

  if (error) {
    console.error("Failed to change college status", error);
    return { success: false, message: "College status could not be changed." };
  }

  revalidatePath("/admin/colleges");
  revalidatePath(`/admin/colleges/${parsedId.data}`);
  return {
    success: true,
    message: college.is_active ? "College deactivated." : "College activated.",
  };
}
