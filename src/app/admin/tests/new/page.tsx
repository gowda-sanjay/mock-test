import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  DashboardError,
  PageHeading,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { TestForm, type TestCollegeOption } from "../test-form";

export default async function NewTestPage() {
  const { profile, supabase } = await requireProfile("super_admin");
  const { data, error } = await supabase
    .from("colleges")
    .select("id, name, code, is_active")
    .order("name", { ascending: true })
    .range(0, 999);

  const colleges: TestCollegeOption[] = (data ?? []).map((college) => ({
    id: college.id,
    name: college.name,
    code: college.code,
    is_active: college.is_active,
  }));

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Assessment delivery"
        title="Create a test"
        description="Set the assessment rules, select questions and choose which colleges are eligible."
        action={
          <Link
            href="/admin/tests"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft size={16} /> Test directory
          </Link>
        }
      />
      {error ? (
        <DashboardError message="College options could not be loaded. Check the Supabase connection and admin RLS policies." />
      ) : (
        <TestForm
          initialTest={null}
          initialQuestions={[]}
          colleges={colleges}
          initialCollegeIds={[]}
        />
      )}
    </DashboardShell>
  );
}
