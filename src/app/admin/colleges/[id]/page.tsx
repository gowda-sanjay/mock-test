import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  KeyRound,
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
import { requireProfile } from "@/lib/auth/require-profile";
import { collegeIdSchema } from "@/lib/validations/college-management";

export default async function CollegeDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsedId = collegeIdSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const { profile, supabase } = await requireProfile("super_admin");
  const collegeId = parsedId.data;

  const [
    collegeResult,
    studentCountResult,
    activeStudentCountResult,
    recentStudentsResult,
    activeCodeCountResult,
    activeCodesResult,
    attemptCountResult,
    submittedAttemptCountResult,
  ] = await Promise.all([
    supabase
      .from("colleges")
      .select("id, name, code, address, contact_email, contact_phone, is_active, created_at, updated_at")
      .eq("id", collegeId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId)
      .eq("role", "student"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId)
      .eq("role", "student")
      .eq("is_active", true),
    supabase
      .from("profiles")
      .select("id, full_name, email, department, semester, is_active, created_at")
      .eq("college_id", collegeId)
      .eq("role", "student")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("access_codes")
      .select("id", { count: "exact", head: true })
      .eq("college_id", collegeId)
      .eq("is_active", true),
    supabase
      .from("access_codes")
      .select("id, code, expires_at, max_uses, usage_count, created_at")
      .eq("college_id", collegeId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("test_attempts")
      .select("id, profiles!inner(college_id)", { count: "exact", head: true })
      .eq("profiles.college_id", collegeId),
    supabase
      .from("test_attempts")
      .select("id, profiles!inner(college_id)", { count: "exact", head: true })
      .eq("profiles.college_id", collegeId)
      .eq("submitted", true),
  ]);

  if (collegeResult.error) {
    console.error("Failed to load college details", collegeResult.error);
    return (
      <DashboardShell
        portal="admin"
        name={profile.full_name}
        email={profile.email}
      >
        <DashboardError message="College details could not be loaded. Check the Supabase connection and admin RLS policies." />
      </DashboardShell>
    );
  }
  if (!collegeResult.data) notFound();

  const queryErrors = [
    studentCountResult.error,
    activeStudentCountResult.error,
    recentStudentsResult.error,
    activeCodeCountResult.error,
    activeCodesResult.error,
    attemptCountResult.error,
    submittedAttemptCountResult.error,
  ].filter((error) => error !== null);

  if (queryErrors.length) {
    console.error("College detail statistics query failed", queryErrors);
  }

  const college = collegeResult.data;
  const activeStudents = activeStudentCountResult.count ?? 0;
  const totalStudents = studentCountResult.count ?? 0;
  const submittedAttempts = submittedAttemptCountResult.count ?? 0;

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <Link
        href="/admin/colleges"
        className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-[#3B82F6]"
      >
        <ArrowLeft size={16} /> Back to colleges
      </Link>
      <PageHeading
        eyebrow={`College code · ${college.code}`}
        title={college.name}
        description="College profile, registration activity and linked access codes."
      />
      {!college.is_active && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This college is inactive. Its profile is preserved, but it is not
          available for new access-code generation.
        </div>
      )}
      {queryErrors.length > 0 ? (
        <DashboardError message="Some college statistics could not be loaded. Check the Supabase connection and RLS policies, then retry." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Registered students"
              value={totalStudents}
              description={`${activeStudents} active · ${totalStudents - activeStudents} inactive`}
              icon={UsersRound}
              tone="blue"
            />
            <StatCard
              label="Active access codes"
              value={activeCodeCountResult.count ?? 0}
              description="Codes enabled for this college"
              icon={KeyRound}
              tone="cyan"
            />
            <StatCard
              label="Test attempts"
              value={attemptCountResult.count ?? 0}
              description="Attempts by students assigned to this college"
              icon={CalendarClock}
              tone="navy"
            />
            <StatCard
              label="Submitted attempts"
              value={submittedAttempts}
              description="Attempts submitted for evaluation"
              icon={CheckCircle2}
              tone="green"
            />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[.8fr_1.2fr]">
            <Panel title="College information" description="Fields available in the current database schema">
              <dl className="space-y-4">
                <div>
                  <dt className="text-xs font-medium text-slate-400">College name</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    {college.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-400">College code</dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-slate-800">
                    {college.code}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-400">Address</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                    {college.address || "Not provided"}
                  </dd>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Contact email</dt>
                    <dd className="mt-1 break-all text-sm text-slate-700">
                      {college.contact_email || "Not provided"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Contact number</dt>
                    <dd className="mt-1 text-sm text-slate-700">
                      {college.contact_phone || "Not provided"}
                    </dd>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Created</dt>
                    <dd className="mt-1 text-sm text-slate-700">
                      {formatDate(college.created_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Last updated</dt>
                    <dd className="mt-1 text-sm text-slate-700">
                      {formatDate(college.updated_at)}
                    </dd>
                  </div>
                </div>
              </dl>
            </Panel>

            <Panel title="Active access codes" description="Registration codes assigned to this college">
              {activeCodesResult.data?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[460px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="pb-3 font-semibold">Code</th>
                        <th className="pb-3 font-semibold">Usage</th>
                        <th className="pb-3 text-right font-semibold">Expires</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeCodesResult.data.map((accessCode) => (
                        <tr key={accessCode.id}>
                          <td className="py-3 pr-3 font-mono text-xs font-bold text-[#0A1F44]">
                            {accessCode.code}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {accessCode.usage_count} /{" "}
                            {accessCode.max_uses ?? "Unlimited"}
                          </td>
                          <td className="py-3 text-right text-xs text-slate-500">
                            {formatDate(accessCode.expires_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title="No active access codes"
                  description="Generate a code from the access-code management page."
                  icon={KeyRound}
                />
              )}
            </Panel>
          </div>

          <div className="mt-6">
            <Panel
              title="Registered students"
              description={`Showing the latest ${recentStudentsResult.data?.length ?? 0} of ${totalStudents} students`}
            >
              {recentStudentsResult.data?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <th className="pb-3 font-semibold">Student</th>
                        <th className="pb-3 font-semibold">Department</th>
                        <th className="pb-3 font-semibold">Semester / year</th>
                        <th className="pb-3 font-semibold">Status</th>
                        <th className="pb-3 text-right font-semibold">Registered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentStudentsResult.data.map((student) => (
                        <tr key={student.id}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-800">
                              {student.full_name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {student.email}
                            </p>
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {student.department || "—"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {student.semester || "—"}
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                student.is_active
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {student.is_active ? "Active" : "Inactive"}
                            </span>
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
                  title="No students registered"
                  description="Student accounts linked to this college will appear here."
                  icon={UsersRound}
                />
              )}
            </Panel>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
