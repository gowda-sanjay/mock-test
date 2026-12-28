"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import { studentProfileUpdateSchema } from "@/lib/validations/student-management";

export type StudentProfileActionState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

const initialError = (message: string): StudentProfileActionState => ({
  status: "error",
  message,
});

function formText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function updateStudentProfileAction(
  _previousState: StudentProfileActionState,
  formData: FormData,
): Promise<StudentProfileActionState> {
  const { profile, supabase } = await requireProfile("student");
  const parsed = studentProfileUpdateSchema.safeParse({
    id: profile.id,
    full_name: formText(formData, "full_name"),
    contact_number: formText(formData, "contact_number"),
    college_id: profile.college_id,
    qualification: formText(formData, "qualification"),
    department: formText(formData, "department"),
    semester: formText(formData, "semester"),
    cgpa: formText(formData, "cgpa"),
    address: formText(formData, "address"),
    gender: formText(formData, "gender"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Review your profile details.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.full_name,
      contact_number: parsed.data.contact_number,
      qualification: parsed.data.qualification,
      department: parsed.data.department,
      semester: parsed.data.semester,
      cgpa: parsed.data.cgpa,
      address: parsed.data.address,
      gender: parsed.data.gender,
      updated_at: new Date().toISOString(),
    })
    .eq("id", profile.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("Student profile update failed", { code: error?.code });
    return initialError("Your profile could not be updated. Please retry.");
  }

  revalidatePath("/student/profile");
  revalidatePath("/student/dashboard");
  return { status: "success", message: "Your profile was updated." };
}
