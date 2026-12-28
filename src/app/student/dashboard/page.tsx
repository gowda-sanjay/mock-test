import Link from "next/link";
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  History,
} from "lucide-react";
import {
  DashboardError,
  EmptyState,
  formatDate,
  PageHeading,
  Panel,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { PortalBrandBanner } from "@/components/branding/portal-branding";
import {
  DashboardAvailableTestPanel,
  DashboardUpcomingTestPanel,
  TestScheduleStats,
  type StudentTestAttempt,
  type StudentTestScheduleItem,
} from "@/components/dashboard/student-test-schedule";
import { requireProfile } from "@/lib/auth/require-profile";

export default async function StudentDashboardPage() {
  const { profile, supabase } = await requireProfile("student");

  const [
    collegeResult,
    availableTestsResult,
    upcomingTestsResult,
    attemptsResult,
    testEligibilityAttemptsResult,
    resultsResult,
    submittedAttemptsCount,
  ] =
    await Promise.all([
      profile.college_id
        ? supabase
            .from("colleges")
            .select("name")
            .eq("id", profile.college_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from("tests")
        .select("id, title, description, category, test_type, status, duration_minutes, start_at, end_at, max_attempts")
        .in("status", ["published", "active"])
        .order("created_at", { ascending: false }),
      supabase
        .from("tests")
        .select("id, title, description, category, test_type, status, duration_minutes, start_at, end_at, max_attempts")
        .eq("status", "scheduled")
        .order("start_at", { ascending: true, nullsFirst: false }),
      supabase
        .from("test_attempts")
        .select("id, test_id, attempt_number, started_at, submitted_at, submitted")
        .eq("student_id", profile.id)
        .order("started_at", { ascending: false })
        .limit(30),
      supabase
        .from("test_attempts")
        .select("test_id, submitted, expires_at")
        .eq("student_id", profile.id),
      supabase
        .from("results")
        .select(
          "id, test_id, total_questions, correct_answers, incorrect_answers, unanswered_questions, total_marks, percentage, time_taken_seconds, created_at",
          { count: "exact" },
        )
        .eq("student_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("test_attempts")
        .select("id", { count: "exact", head: true })
        .eq("student_id", profile.id)
        .eq("submitted", true),
    ]);

  const attemptedTestIds = [
    ...new Set([
      ...(attemptsResult.data ?? []).map((attempt) => attempt.test_id),
      ...(resultsResult.data ?? []).map((result) => result.test_id),
    ]),
  ];

  let attemptedTests: Array<{
    id: string;
    title: string;
    test_type: string;
    status: string;
    duration_minutes: number;
    start_at: string | null;
    end_at: string | null;
  }> = [];
  let attemptedTestsError: string | null = null;

  if (attemptedTestIds.length) {
    const testDetailsResult = await supabase
      .from("tests")
      .select("id, title, test_type, status, duration_minutes, start_at, end_at")
      .in("id", attemptedTestIds);
    attemptedTests = testDetailsResult.data ?? [];
    attemptedTestsError = testDetailsResult.error?.message ?? null;
  }

  const errors = [
    collegeResult.error,
    availableTestsResult.error,
    upcomingTestsResult.error,
    attemptsResult.error,
    testEligibilityAttemptsResult.error,
    submittedAttemptsCount.error,
    resultsResult.error,
    attemptedTestsError,
  ].filter(Boolean);

  if (errors.length) {
    console.error("Student dashboard query failed", errors);
  }

  const testCandidates = [
    ...(availableTestsResult.data ?? []),
    ...(upcomingTestsResult.data ?? []),
  ];
  const scheduleTests: StudentTestScheduleItem[] = [
    ...new Map(testCandidates.map((test) => [test.id, test])).values(),
  ];
  const eligibilityAttempts: StudentTestAttempt[] =
    testEligibilityAttemptsResult.data ?? [];
  const attempts = attemptsResult.data ?? [];
  const publishedResults = resultsResult.data ?? [];
  const testById = new Map(
    [...scheduleTests, ...attemptedTests].map((test) => [
      test.id,
      test,
    ]),
  );
  const policySetupWarning =
    (profile.college_id !== null && collegeResult.data === null) ||
    attemptedTests.length < attemptedTestIds.length;

  const completedCount = submittedAttemptsCount.count ?? 0;
  const publishedResultCount = resultsResult.count ?? 0;
  const pendingResults = Math.max(
    0,
    completedCount - publishedResultCount,
  );
  const recentAttempts = attempts.slice(0, 6);
  const firstName = profile.full_name.split(/\s+/)[0] || "Student";

  return (
    <DashboardShell
      portal="student"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Student workspace"
        title={`Welcome back, ${firstName}`}
        description="Your assessment activity and progress, all in one place."
        action={
          <Link
            href="/student/available-tests"
            className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-600"
          >
            Explore tests <BookOpenCheck size={16} />
          </Link>
        }
      />

      <PortalBrandBanner />

      {errors.length > 0 ? (
        <DashboardError message="Some dashboard information could not be loaded. Check the Supabase connection and Row Level Security policies, then retry." />
      ) : (
        <>
          {policySetupWarning && (
            <div
              role="status"
              className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"
            >
              Some assigned college or past test details are not visible. Apply
              the dashboard student-read policies in{" "}
              <code className="font-semibold">
                202612230002_dashboard_student_read_policies.sql
              </code>
              .
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <TestScheduleStats tests={scheduleTests} />
            <StatCard
              label="Completed tests"
              value={completedCount}
              description="Submitted attempts"
              icon={CheckCircle2}
              tone="green"
            />
            <StatCard
              label="Pending results"
              value={pendingResults}
              description="Submitted attempts not yet published"
              icon={Clock3}
              tone="amber"
            />
            <StatCard
              label="Published results"
              value={publishedResultCount}
              description="Results released to your account"
              icon={Award}
              tone="navy"
            />
          </div>

          <div className="mt-7 grid gap-6 xl:grid-cols-[.85fr_1.15fr]">
            <Panel title="Profile summary" description="Your registered student details">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
                <div className="col-span-2">
                  <dt className="text-xs font-medium text-slate-400">Full name</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    {profile.full_name}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs font-medium text-slate-400">Email</dt>
                  <dd className="mt-1 break-all text-sm font-semibold text-slate-800">
                    {profile.email}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs font-medium text-slate-400">College</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    {profile.college_id
                      ? collegeResult.data?.name || "Details unavailable"
                      : "Not assigned"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-400">Department</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    {profile.department || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-400">Semester / year</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    {profile.semester || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-400">Qualification</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    {profile.qualification || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-400">CGPA</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    {profile.cgpa ?? "—"}
                  </dd>
                </div>
              </dl>
            </Panel>

            <DashboardAvailableTestPanel
              tests={scheduleTests}
              attempts={eligibilityAttempts}
            />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <DashboardUpcomingTestPanel tests={scheduleTests} />

            <Panel
              title="Test history"
              description="Your latest assessment attempts"
              action={
                <Link
                  href="/student/history"
                  className="text-xs font-semibold text-[#3B82F6] hover:text-blue-700"
                >
                  View history
                </Link>
              }
            >
              {recentAttempts.length ? (
                <div className="space-y-1">
                  {recentAttempts.map((attempt) => {
                    const test = testById.get(attempt.test_id);
                    return (
                      <div
                        key={attempt.id}
                        className="flex items-center justify-between gap-4 rounded-xl px-2 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                            <History size={18} />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {test?.title || "Assessment details unavailable"}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Attempt {attempt.attempt_number} ·{" "}
                              {attempt.submitted ? "Submitted" : "In progress"}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs text-slate-500">
                          {formatDate(attempt.submitted_at || attempt.started_at)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  title="No test history yet"
                  description="Your assessment attempts will be recorded here."
                  icon={History}
                />
              )}
            </Panel>
          </div>

          <div className="mt-6">
            <Panel
              title="Published results"
              description="Results approved and released by your administrator"
              action={
                <Link
                  href="/student/results"
                  className="text-xs font-semibold text-[#3B82F6] hover:text-blue-700"
                >
                  View all results
                </Link>
              }
            >
              {publishedResults.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="pb-3 font-semibold">Assessment</th>
                        <th className="pb-3 font-semibold">Correct</th>
                        <th className="pb-3 font-semibold">Score</th>
                        <th className="pb-3 font-semibold">Percentage</th>
                        <th className="pb-3 text-right font-semibold">Published</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {publishedResults.slice(0, 6).map((result) => (
                        <tr key={result.id}>
                          <td className="py-3 pr-3 font-semibold text-slate-800">
                            {testById.get(result.test_id)?.title ||
                              "Assessment details unavailable"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {result.correct_answers} / {result.total_questions}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">{result.total_marks}</td>
                          <td className="py-3 pr-3 font-semibold text-[#2563eb]">
                            {result.percentage}%
                          </td>
                          <td className="py-3 text-right text-xs text-slate-500">
                            {formatDate(result.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title="No published results yet"
                  description="Once your results are approved and published, they will appear here."
                  icon={Award}
                />
              )}
            </Panel>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
