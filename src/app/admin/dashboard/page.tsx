import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Clock3,
  UserPlus,
  UsersRound,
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
import { requireProfile } from "@/lib/auth/require-profile";

export default async function AdminDashboardPage() {
  const { profile, supabase } = await requireProfile("super_admin");

  const [
    studentsCount,
    collegesCount,
    testsCount,
    activeTestsCount,
    scheduledTestsCount,
    pendingResultsCount,
    recentStudents,
    recentSubmissions,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "student"),
    supabase.from("colleges").select("id", { count: "exact", head: true }),
    supabase.from("tests").select("id", { count: "exact", head: true }),
    supabase
      .from("tests")
      .select("id", { count: "exact", head: true })
      .in("status", ["active", "published"]),
    supabase
      .from("tests")
      .select("id", { count: "exact", head: true })
      .eq("status", "scheduled"),
    supabase
      .from("results")
      .select("id", { count: "exact", head: true })
      .eq("approval_status", "pending"),
    supabase
      .from("profiles")
      .select("id, full_name, email, department, semester, college_id, created_at")
      .eq("role", "student")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("test_attempts")
      .select("id, test_id, student_id, submitted_at")
      .eq("submitted", true)
      .order("submitted_at", { ascending: false })
      .limit(6),
  ]);

  const queryErrors: string[] = [
    studentsCount.error,
    collegesCount.error,
    testsCount.error,
    activeTestsCount.error,
    scheduledTestsCount.error,
    pendingResultsCount.error,
    recentStudents.error,
    recentSubmissions.error,
  ]
    .filter((error) => error !== null)
    .map((error) => error.message);

  const registeredStudents = recentStudents.data ?? [];
  const submissions = recentSubmissions.data ?? [];
  const collegeIds = [
    ...new Set(
      registeredStudents
        .map((student) => student.college_id)
        .filter((id): id is string => id !== null),
    ),
  ];
  const submissionStudentIds = [
    ...new Set(submissions.map((submission) => submission.student_id)),
  ];
  const submissionTestIds = [
    ...new Set(submissions.map((submission) => submission.test_id)),
  ];

  const [collegesForStudents, submissionProfiles, submissionTests] =
    await Promise.all([
      collegeIds.length
        ? supabase.from("colleges").select("id, name").in("id", collegeIds)
        : Promise.resolve({ data: [], error: null }),
      submissionStudentIds.length
        ? supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", submissionStudentIds)
        : Promise.resolve({ data: [], error: null }),
      submissionTestIds.length
        ? supabase
            .from("tests")
            .select("id, title")
            .in("id", submissionTestIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  for (const error of [
    collegesForStudents.error,
    submissionProfiles.error,
    submissionTests.error,
  ]) {
    if (error) queryErrors.push(error.message);
  }

  if (queryErrors.length) {
    console.error("Admin dashboard query failed", queryErrors);
  }

  const collegeNameById = new Map(
    (collegesForStudents.data ?? []).map((college) => [college.id, college.name]),
  );
  const studentNameById = new Map(
    (submissionProfiles.data ?? []).map((student) => [
      student.id,
      student.full_name,
    ]),
  );
  const testTitleById = new Map(
    (submissionTests.data ?? []).map((test) => [test.id, test.title]),
  );
  const firstName = profile.full_name.split(/\s+/)[0] || "Admin";

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Overview"
        title={`Good day, ${firstName}`}
        description="Here is what's happening across your assessment platform."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/schedules"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0A1F44] shadow-sm transition hover:bg-slate-50"
            >
              <CalendarClock size={16} /> Schedule tests
            </Link>
            <Link
              href="/admin/tests"
              className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-600"
            >
              Create a test <ArrowRight size={16} />
            </Link>
          </div>
        }
      />

      <PortalBrandBanner />

      {queryErrors.length > 0 ? (
        <DashboardError message="Dashboard information could not be loaded from Supabase. Check the database connection and Row Level Security policies, then retry." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Registered students"
              value={studentsCount.count ?? 0}
              description="Student accounts on the platform"
              icon={UsersRound}
              tone="blue"
            />
            <StatCard
              label="Colleges"
              value={collegesCount.count ?? 0}
              description="Institutions connected to SynKode"
              icon={Building2}
              tone="cyan"
            />
            <StatCard
              label="Total tests"
              value={testsCount.count ?? 0}
              description="Including drafts and archived tests"
              icon={ClipboardCheck}
              tone="navy"
            />
            <StatCard
              label="Active tests"
              value={activeTestsCount.count ?? 0}
              description="Currently active assessments"
              icon={Activity}
              tone="green"
            />
            <StatCard
              label="Scheduled tests"
              value={scheduledTestsCount.count ?? 0}
              description="Tests with scheduled status"
              icon={CalendarClock}
              tone="cyan"
            />
            <StatCard
              label="Pending approvals"
              value={pendingResultsCount.count ?? 0}
              description="Evaluated results awaiting review"
              icon={Clock3}
              tone="amber"
            />
          </div>

          <div className="mt-7 grid gap-6 xl:grid-cols-2">
            <Panel
              title="Recent registrations"
              description="The latest students added to your platform"
              action={
                <Link
                  href="/admin/students"
                  className="text-xs font-semibold text-[#3B82F6] hover:text-blue-700"
                >
                  View students
                </Link>
              }
            >
              {registeredStudents.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="pb-3 font-semibold">Student</th>
                        <th className="pb-3 font-semibold">Department</th>
                        <th className="pb-3 font-semibold">College</th>
                        <th className="pb-3 text-right font-semibold">Registered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {registeredStudents.map((student) => (
                        <tr key={student.id}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-800">{student.full_name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{student.email}</p>
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {student.department || "—"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {student.college_id
                              ? collegeNameById.get(student.college_id) || "—"
                              : "—"}
                          </td>
                          <td className="py-3 text-right text-xs text-slate-500">
                            {formatDate(student.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title="No student registrations yet"
                  description="New student accounts will appear here when they register."
                  icon={UserPlus}
                />
              )}
            </Panel>

            <Panel
              title="Recent submissions"
              description="Latest completed examination attempts"
              action={
                <Link
                  href="/admin/results"
                  className="text-xs font-semibold text-[#3B82F6] hover:text-blue-700"
                >
                  Review results
                </Link>
              }
            >
              {submissions.length ? (
                <div className="space-y-1">
                  {submissions.map((submission) => (
                    <div
                      key={submission.id}
                      className="flex items-center justify-between gap-4 rounded-xl px-2 py-3 hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                          <ClipboardCheck size={18} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {studentNameById.get(submission.student_id) || "Student"}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {testTitleById.get(submission.test_id) || "Assessment"}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-right text-xs text-slate-500">
                        {formatDate(submission.submitted_at)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No test submissions yet"
                  description="Submitted attempts will show up here for review."
                  icon={ClipboardCheck}
                />
              )}
            </Panel>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
