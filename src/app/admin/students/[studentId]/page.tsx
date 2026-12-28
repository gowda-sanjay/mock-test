import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  DashboardError,
  PageHeading,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { z } from "zod";
import {
  StudentForm,
  type StudentCollegeOption,
  type StudentProfileRecord,
} from "../student-form";

const studentIdSchema = z.uuid();

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const parsedId = studentIdSchema.safeParse(studentId);
  if (!parsedId.success) notFound();

  const { profile, supabase } = await requireProfile("super_admin");
  const [studentResult, collegesResult] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, full_name, contact_number, email, college_id, qualification, department, semester, cgpa, address, gender, is_active, created_at",
      )
      .eq("id", parsedId.data)
      .eq("role", "student")
      .maybeSingle(),
    supabase
      .from("colleges")
      .select("id, name, is_active")
      .order("name", { ascending: true })
      .range(0, 999),
  ]);

  const loadError = studentResult.error ?? collegesResult.error;
  if (loadError) {
    console.error("Student detail query failed", { code: loadError.code });
    return (
      <DashboardShell
        portal="admin"
        name={profile.full_name}
        email={profile.email}
      >
        <DashboardError message="Student details could not be loaded. Check the Super Admin RLS policies and database connection." />
      </DashboardShell>
    );
  }

  if (!studentResult.data) notFound();
  const student: StudentProfileRecord = {
    ...studentResult.data,
    cgpa:
      studentResult.data.cgpa === null
        ? null
        : Number(studentResult.data.cgpa),
  };
  const colleges: StudentCollegeOption[] = (collegesResult.data ?? []).map(
    (college) => ({
      id: college.id,
      name: college.name,
      is_active: college.is_active,
    }),
  );

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Student management"
        title={student.full_name}
        description="Review the student's registered profile and maintain their contact and academic details."
        action={
          <Link
            href="/admin/students"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft size={16} /> Student directory
          </Link>
        }
      />
      <StudentForm student={student} colleges={colleges} />
    </DashboardShell>
  );
}
