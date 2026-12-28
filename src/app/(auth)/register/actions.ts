"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmailVerificationCallbackUrl } from "@/lib/auth/email-verification";
import {
  studentRegistrationSchema,
  type RegistrationActionState,
} from "@/lib/validations/auth";

function formValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function registerStudentAction(
  _previousState: RegistrationActionState,
  formData: FormData,
): Promise<RegistrationActionState> {
  const values = {
    fullName: formValue(formData, "fullName"),
    contactNumber: formValue(formData, "contactNumber"),
    email: formValue(formData, "email"),
    qualification: formValue(formData, "qualification"),
    department: formValue(formData, "department"),
    semester: formValue(formData, "semester"),
    cgpa: formValue(formData, "cgpa"),
    address: formValue(formData, "address"),
    gender: formValue(formData, "gender"),
    password: formValue(formData, "password"),
    confirmPassword: formValue(formData, "confirmPassword"),
  };
  const retainedValues = {
    fullName: values.fullName,
    contactNumber: values.contactNumber,
    email: values.email,
    qualification: values.qualification,
    department: values.department,
    semester: values.semester,
    cgpa: values.cgpa,
    address: values.address,
    gender: values.gender,
  };
  const parsed = studentRegistrationSchema.safeParse(values);

  if (!parsed.success) {
    return {
      status: "error",
      message: "Review the highlighted information and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
      values: retainedValues,
    };
  }

  const emailRedirectTo = getEmailVerificationCallbackUrl();
  if (!emailRedirectTo) {
    return {
      status: "error",
      message:
        "Email verification is not configured. Use http://localhost:3000 or http://127.0.0.1:3000 for local development, or set NEXT_PUBLIC_SITE_URL to this portal's HTTPS origin.",
      values: retainedValues,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
    options: {
      emailRedirectTo,
      data: {
        account_type: "student",
        full_name: parsed.data.fullName,
        contact_number: parsed.data.contactNumber,
        qualification: parsed.data.qualification,
        department: parsed.data.department,
        semester: parsed.data.semester,
        cgpa: String(parsed.data.cgpa),
        address: parsed.data.address,
        gender: parsed.data.gender,
      },
    },
  });

  if (error || !data.user) {
    if (error) {
      console.error("Student registration failed", { status: error.status });
    }
    return {
      status: "error",
      message: "We couldn't create the account. Check the details or sign in if you already registered.",
      values: retainedValues,
    };
  }

  if (data.session) {
    redirect("/student/dashboard");
  }

  redirect(`/verify-email?email=${encodeURIComponent(parsed.data.email.toLowerCase())}`);
}
