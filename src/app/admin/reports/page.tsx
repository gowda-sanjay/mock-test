import {
  Activity,
  Award,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  GraduationCap,
  UsersRound,
} from "lucide-react";
import {
  DashboardError,
  PageHeading,
  Panel,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { ReportsCharts } from "@/components/dashboard/reports-charts";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  reportFiltersSchema,
  reportQuery,
  reportsAnalyticsSchema,
  type ReportFilters,
} from "@/lib/validations/reports";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function filtersFromSearch(params: SearchParams) {
  return reportFiltersSchema.safeParse({
    dateFrom: first(params.dateFrom),
    dateTo: first(params.dateTo),
    collegeId: first(params.collegeId),
    testId: first(params.testId),
    department: first(params.department),
    status: first(params.status) ?? "all",
  });
}

function FilterForm({
  filters,
  colleges,
  tests,
  departments,
}: {
  filters: ReportFilters;
  colleges: { id: string; name: string }[];
  tests: { id: string; title: string }[];
  departments: string[];
}) {
  return (
    <Panel
      title="Report filters"
      description="Dates filter registrations and assessment activity by their respective event dates."
      className="mb-6"
      action={
        <a
          href={`/api/admin/reports/export${reportQuery(filters).size ? `?${reportQuery(filters).toString()}` : ""}`}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70]"
        >
          Export Excel
        </a>
      }
    >
      <form
        method="get"
        action="/admin/reports"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">From date</span>
          <input
            type="date"
            name="dateFrom"
            defaultValue={filters.dateFrom ?? ""}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          />
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">To date</span>
          <input
            type="date"
            name="dateTo"
            defaultValue={filters.dateTo ?? ""}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          />
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">College</span>
          <select
            name="collegeId"
            defaultValue={filters.collegeId ?? ""}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          >
            <option value="">All colleges</option>
            {colleges.map((college) => (
              <option key={college.id} value={college.id}>{college.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">Test</span>
          <select
            name="testId"
            defaultValue={filters.testId ?? ""}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          >
            <option value="">All tests</option>
            {tests.map((test) => (
              <option key={test.id} value={test.id}>{test.title}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">Department</span>
          <select
            name="department"
            defaultValue={filters.department ?? ""}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          >
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department} value={department}>{department}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">Result status</span>
          <select
            name="status"
            defaultValue={filters.status}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending approval</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="published">Published</option>
          </select>
        </label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3 xl:col-span-6">
          <button
            type="submit"
            className="rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600"
          >
            Apply filters
          </button>
          <a
            href="/admin/reports"
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Clear
          </a>
        </div>
      </form>
    </Panel>
  );
}

function DistributionPanel({
  title,
  rows,
}: {
  title: string;
  rows: { name: string; count: number }[];
}) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <Panel title={title}>
      {rows.length ? (
        <div className="space-y-3">
          {rows.slice(0, 10).map((row) => (
            <div key={row.name}>
              <div className="mb-1 flex justify-between gap-3 text-xs">
                <span className="truncate text-slate-700">{row.name}</span>
                <strong className="shrink-0 text-[#0A1F44]">{row.count.toLocaleString()}</strong>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#3B82F6]"
                  style={{ width: `${(row.count / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-slate-500">No matching records.</p>
      )}
    </Panel>
  );
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [{ profile, supabase }, params] = await Promise.all([
    requireProfile("super_admin"),
    searchParams,
  ]);
  const parsedFilters = filtersFromSearch(params);
  const filters: ReportFilters = parsedFilters.success
    ? parsedFilters.data
    : { status: "all" };

  const [reportResult, collegesResult, testsResult, departmentsResult] =
    await Promise.all([
      supabase.rpc("admin_reports_analytics", {
        p_date_from: filters.dateFrom ?? null,
        p_date_to: filters.dateTo ?? null,
        p_college_id: filters.collegeId ?? null,
        p_test_id: filters.testId ?? null,
        p_department: filters.department ?? null,
        p_status: filters.status,
      }),
      supabase.from("colleges").select("id, name").order("name"),
      supabase.from("tests").select("id, title").order("title"),
      supabase.from("profiles").select("department").eq("role", "student").not("department", "is", null).order("department"),
    ]);

  const report = reportsAnalyticsSchema.safeParse(reportResult.data);
  const queryFailures = [
    { operation: "Analytics RPC", error: reportResult.error },
    { operation: "College filters", error: collegesResult.error },
    { operation: "Test filters", error: testsResult.error },
    { operation: "Department filters", error: departmentsResult.error },
  ].flatMap(({ operation, error }) =>
    error ? [{ operation, error }] : [],
  );
  let loadError: string | null = null;
  if (!parsedFilters.success) {
    loadError = "These report filters are invalid. Clear them and try again.";
  } else if (queryFailures.length > 0) {
    const diagnostics = queryFailures.map(({ operation, error }) => ({
      operation,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    }));
    console.error(`Admin reports queries failed: ${JSON.stringify(diagnostics)}`);

    const failureSummaries = queryFailures.map(({ operation, error }) => {
      if (
        operation === "Analytics RPC" &&
        ["PGRST202", "42883"].includes(error.code)
      ) {
        return `${operation} is missing (${error.code}); verify migration 202612240001_reports_analytics.sql`;
      }
      if (error.code === "42501") {
        return `${operation} permission denied (${error.code}); verify Super Admin access and database grants`;
      }
      return `${operation} failed (${error.code || "unknown error"})`;
    });
    loadError = `Reports could not be loaded: ${failureSummaries.join("; ")}. Check server logs for the Supabase error details.`;
  } else if (!report.success) {
    console.error("Admin reports RPC returned an invalid response shape");
    loadError = "The analytics response was invalid. Please retry.";
  }

  const departments = [
    ...new Set(
      (departmentsResult.data ?? [])
        .map((row) => row.department?.trim())
        .filter((department): department is string => Boolean(department)),
    ),
  ];

  return (
    <DashboardShell portal="admin" name={profile.full_name} email={profile.email}>
      <PageHeading
        eyebrow="Measure what matters"
        title="Reports & analytics"
        description="Explore registrations, assessment participation, results, and question performance using aggregated Supabase data."
      />
      {loadError ? (
        <DashboardError message={loadError} />
      ) : report.success ? (
        <>
          <FilterForm
            filters={filters}
            colleges={collegesResult.data ?? []}
            tests={testsResult.data ?? []}
            departments={departments}
          />
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard label="Registered students" value={report.data.overview.total_students} description="Students matching the selected cohort filters" icon={UsersRound} tone="blue" />
            <StatCard label="Colleges" value={report.data.overview.total_colleges} description="Registered institutions in the selected scope" icon={Building2} tone="cyan" />
            <StatCard label="Tests created" value={report.data.overview.total_tests} description="Tests matching college and test date filters" icon={ClipboardCheck} tone="navy" />
            <StatCard label="Published tests" value={report.data.overview.published_tests} description="Currently published instant tests" icon={ClipboardCheck} tone="green" />
            <StatCard label="Scheduled tests" value={report.data.overview.scheduled_tests} description="Tests configured with a scheduled window" icon={ClipboardCheck} tone="cyan" />
            <StatCard label="Completed tests" value={report.data.overview.completed_tests} description="Tests marked completed by the administrator" icon={CheckCircle2} tone="amber" />
            <StatCard label="Test attempts" value={report.data.overview.total_attempts} description="Started attempts in the selected activity scope" icon={Activity} tone="blue" />
            <StatCard label="Completed exams" value={report.data.overview.completed_examinations} description="Attempts submitted by students" icon={CheckCircle2} tone="green" />
            <StatCard label="Pending approvals" value={report.data.overview.pending_approvals} description="Submissions awaiting Super Admin review" icon={Clock3} tone="amber" />
            <StatCard label="Published results" value={report.data.overview.published_results} description="Approved scores visible to students" icon={FileCheck2} tone="cyan" />
            <StatCard label="Average score" value={`${report.data.overview.average_score.toFixed(2)}%`} description="Mean percentage across matching submissions" icon={Award} tone="navy" />
            <StatCard label="Pass percentage" value={`${report.data.overview.overall_pass_percentage.toFixed(2)}%`} description="Submissions at or above their test pass threshold" icon={GraduationCap} tone="green" />
          </div>

          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <StatCard label="Active students" value={report.data.overview.active_students} description="Active student profiles in the selected cohort" icon={UsersRound} tone="green" />
            <StatCard label="Inactive students" value={report.data.overview.inactive_students} description="Inactive student profiles in the selected cohort" icon={UsersRound} tone="amber" />
          </div>

          <ReportsCharts report={report.data} />

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <DistributionPanel title="Department distribution" rows={report.data.department_distribution} />
            <DistributionPanel title="Qualification distribution" rows={report.data.qualification_distribution} />
          </div>

          <Panel
            title="College-wise performance"
            description="Participation is the number of distinct students with a matching submitted result. Averages and pass rates use submitted results."
            className="mt-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">College</th>
                    <th className="px-3 py-2 text-right font-semibold">Students</th>
                    <th className="px-3 py-2 text-right font-semibold">Participants</th>
                    <th className="px-3 py-2 text-right font-semibold">Average</th>
                    <th className="px-3 py-2 text-right font-semibold">Pass rate</th>
                    <th className="px-3 py-2 text-right font-semibold">Highest</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.data.college_performance.map((row) => (
                    <tr key={row.college_id}>
                      <td className="px-3 py-3 font-semibold text-[#0A1F44]">{row.college_name}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.registered_students.toLocaleString()}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.test_participation.toLocaleString()}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.average_score?.toFixed(2) ?? "—"}%</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.pass_percentage.toFixed(2)}%</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.highest_score?.toFixed(2) ?? "—"}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!report.data.college_performance.length && (
                <p className="py-8 text-center text-sm text-slate-500">No colleges match the selected scope.</p>
              )}
            </div>
          </Panel>

          <Panel
            title="Test performance"
            description="Participation rate uses active, college-eligible students as the denominator; pass/fail rates use evaluated submissions."
            className="mt-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Test</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 text-right font-semibold">Participation</th>
                    <th className="px-3 py-2 text-right font-semibold">Rate</th>
                    <th className="px-3 py-2 text-right font-semibold">Average</th>
                    <th className="px-3 py-2 text-right font-semibold">High / low</th>
                    <th className="px-3 py-2 text-right font-semibold">Pass / fail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.data.test_performance.map((row) => (
                    <tr key={row.test_id}>
                      <td className="max-w-xs px-3 py-3 font-semibold text-[#0A1F44]">{row.test_name}</td>
                      <td className="px-3 py-3 capitalize text-slate-600">{row.status}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.participation.toLocaleString()} / {row.eligible_students.toLocaleString()}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.participation_rate.toFixed(2)}%</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.average_score?.toFixed(2) ?? "—"}%</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.highest_score?.toFixed(2) ?? "—"}% / {row.lowest_score?.toFixed(2) ?? "—"}%</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.pass_percentage.toFixed(1)}% / {row.fail_percentage.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!report.data.test_performance.length && (
                <p className="py-8 text-center text-sm text-slate-500">No tests match the selected scope.</p>
              )}
            </div>
          </Panel>
        </>
      ) : null}
    </DashboardShell>
  );
}
