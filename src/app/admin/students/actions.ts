"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import { studentProfileUpdateSchema } from "@/lib/validations/student-management";

export type StudentUpdateState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

const initialError = (message: string): StudentUpdateState => ({
  status: "error",
  message,
});

function formText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function formNumberOrNull(formData: FormData, name: string) {
  const value = formText(formData, name).trim();
  return value ? Number(value) : null;
}

export async function updateStudentAction(
  _previousState: StudentUpdateState,
  formData: FormData,
): Promise<StudentUpdateState> {
  const { supabase } = await requireProfile("super_admin");
  const parsed = studentProfileUpdateSchema.safeParse({
    id: formText(formData, "id"),
    full_name: formText(formData, "full_name"),
    contact_number: formText(formData, "contact_number"),
    college_id: formText(formData, "college_id"),
    qualification: formText(formData, "qualification"),
    department: formText(formData, "department"),
    semester: formText(formData, "semester"),
    cgpa: formNumberOrNull(formData, "cgpa"),
    address: formText(formData, "address"),
    gender: formText(formData, "gender"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Review the student details and correct the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data, error } = await supabase.rpc("update_student_profile", {
    p_student_id: parsed.data.id,
    p_full_name: parsed.data.full_name,
    p_contact_number: parsed.data.contact_number,
    p_college_id: parsed.data.college_id,
    p_qualification: parsed.data.qualification,
    p_department: parsed.data.department,
    p_semester: parsed.data.semester,
    p_cgpa: parsed.data.cgpa,
    p_address: parsed.data.address,
    p_gender: parsed.data.gender,
  });

  if (error) {
    console.error("Student profile update failed", { code: error.code });
    return initialError(
      error.code === "23503"
        ? "The selected college is no longer available. Refresh and try again."
        : "Student details could not be updated. Please retry.",
    );
  }
  if (data !== true) {
    return initialError("Student not found.");
  }

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${parsed.data.id}`);
  revalidatePath("/admin/dashboard");
  return { status: "success", message: "Student details updated." };
}
