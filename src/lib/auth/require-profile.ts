import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type DashboardRole = "super_admin" | "student";

export async function requireProfile(role: DashboardRole) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(
      "id, role, full_name, email, contact_number, college_id, qualification, department, semester, cgpa, is_active, created_at",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Failed to load authenticated profile", error);
    throw new Error("Your profile could not be loaded. Please try again later.");
  }

  if (!profile) {
    redirect("/login?error=profile");
  }

  if (!profile.is_active) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Inactive account session could not be cleared", {
        code: signOutError.code,
      });
    }
    redirect("/login?error=inactive");
  }

  if (profile.role !== role) {
    if (profile.role === "super_admin") {
      redirect("/admin/dashboard");
    }
    if (profile.role === "student") {
      redirect("/student/dashboard");
    }
    redirect("/");
  }

  return { profile, supabase };
}
