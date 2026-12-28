import { notFound } from "next/navigation";
import {
  DashboardError,
  PageHeading,
  Panel,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { TestAccessGate } from "./access-code-entry";

function readExamSummary(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const row: unknown = value[0];
  if (
    typeof row !== "object" ||
    row === null ||
    !("total_questions" in row) ||
    !("total_marks" in row)
  ) {
    return null;
  }

  const totalQuestions = Number(row.total_questions);
  const totalMarks = Number(row.total_marks);
  if (
    !Number.isSafeInteger(totalQuestions) ||
    totalQuestions < 0 ||
    !Number.isFinite(totalMarks) ||
    totalMarks < 0
  ) {
    return null;
  }

  return { totalQuestions, totalMarks };
}

export default async function StartTestPage({
  params,
}: {
  params: Promise<{ testId: string }>;
}) {
  const { testId } = await params;
  const { profile, supabase } = await requireProfile("student");

  const { data: test, error } = await supabase
    .from("tests")
    .select(
      "id, title, description, status, duration_minutes, start_at, end_at, instructions, negative_marking",
    )
    .eq("id", testId)
    .maybeSingle();

  if (error) {
    console.error("Failed to load test start information", { code: error.code });
    return (
      <DashboardShell
        portal="student"
        name={profile.full_name}
        email={profile.email}
      >
        <DashboardError message="Assessment information could not be loaded. Please retry." />
      </DashboardShell>
    );
  }

  if (!test) notFound();

  const { data: summaryData, error: summaryError } = await supabase.rpc(
    "get_student_exam_instructions",
    { p_test_id: test.id },
  );
  if (summaryError) {
    console.error("Failed to load exam instructions", {
      code: summaryError.code,
    });
    return (
      <DashboardShell
        portal="student"
        name={profile.full_name}
        email={profile.email}
      >
        <DashboardError message="Examination instructions could not be loaded. Please retry." />
      </DashboardShell>
    );
  }

  const examSummary = readExamSummary(summaryData);
  if (!examSummary || examSummary.totalQuestions === 0) notFound();

  return (
    <DashboardShell
      portal="student"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Start assessment"
        title={test.title}
        description="Verify your college access code before creating a test attempt."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(360px,.9fr)]">
        <Panel title="Assessment details">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-400">Duration</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-800">
                {test.duration_minutes} minutes
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-400">Schedule</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-800">
                {test.start_at
                  ? new Intl.DateTimeFormat("en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(test.start_at))
                  : "Available now"}
              </dd>
            </div>
          </dl>
          {test.description && (
            <p className="mt-5 whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {test.description}
            </p>
          )}
          {test.instructions && (
            <div className="mt-5 rounded-xl bg-blue-50 p-4">
              <h3 className="text-sm font-semibold text-[#0A1F44]">
                Instructions
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {test.instructions}
              </p>
            </div>
          )}
        </Panel>

        <TestAccessGate
          testId={test.id}
          testName={test.title}
          test={test}
          studentActive={profile.is_active}
          totalQuestions={examSummary.totalQuestions}
          totalMarks={examSummary.totalMarks}
        />
      </div>
    </DashboardShell>
  );
}
