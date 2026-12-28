import {
  Award,
  Building2,
  CheckCircle2,
  Clock3,
  FileCheck2,
  ShieldCheck,
} from "lucide-react";
import {
  DashboardError,
  EmptyState,
  PageHeading,
  Panel,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  adminCollegePerformanceRowSchema,
  adminResultListRowSchema,
  adminResultsSummaryRowSchema,
  resultsFiltersSchema,
  type ResultsFilters,
} from "@/lib/validations/results";
import { ResultsManager } from "./results-manager";

const PAGE_SIZE = 20;

type RawSearchParams = {
  search?: string | string[];
  collegeId?: string | string[];
  testId?: string | string[];
  dateFrom?: string | string[];
  dateTo?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function firstRow(value: unknown) {
  return Array.isArray(value) ? value[0] : value;
}

function parseFilters(raw: RawSearchParams): ResultsFilters {
  const parsed = resultsFiltersSchema.safeParse({
    search: firstValue(raw.search) ?? "",
    collegeId: firstValue(raw.collegeId),
    testId: firstValue(raw.testId),
    dateFrom: firstValue(raw.dateFrom),
    dateTo: firstValue(raw.dateTo),
    status: firstValue(raw.status) ?? "all",
    page: firstValue(raw.page) ?? "1",
  });
  return parsed.success
    ? parsed.data
    : {
        search: "",
        collegeId: undefined,
        testId: undefined,
        dateFrom: undefined,
        dateTo: undefined,
        status: "all",
        page: 1,
      };
}

async function queryResults(
  supabase: Awaited<ReturnType<typeof requireProfile>>["supabase"],
  filters: ResultsFilters,
  page: number,
) {
  return supabase.rpc("admin_search_results", {
    p_search: filters.search || null,
    p_college_id: filters.collegeId ?? null,
    p_test_id: filters.testId ?? null,
    p_date_from: filters.dateFrom ?? null,
    p_date_to: filters.dateTo ?? null,
    p_status: filters.status,
    p_page: page,
    p_page_size: PAGE_SIZE,
  });
}

export default async function AdminResultsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const [{ profile, supabase }, rawSearchParams] = await Promise.all([
    requireProfile("super_admin"),
    searchParams,
  ]);
  const filters = parseFilters(rawSearchParams);
  const requestedPage = filters.page;
  const [summaryResult, collegePerformanceResult, firstResults, collegesResult, testsResult] =
    await Promise.all([
      supabase.rpc("admin_results_summary"),
      supabase.rpc("admin_results_by_college"),
      queryResults(supabase, filters, 1),
      supabase.from("colleges").select("id, name").order("name"),
      supabase.from("tests").select("id, title").order("title"),
    ]);

  const summary = adminResultsSummaryRowSchema.safeParse(
    firstRow(summaryResult.data),
  );
  const collegePerformance = adminCollegePerformanceRowSchema
    .array()
    .safeParse(collegePerformanceResult.data ?? []);
  const firstRows = adminResultListRowSchema
    .array()
    .safeParse(firstResults.data ?? []);

  let loadError: string | null = null;
  for (const error of [
    summaryResult.error,
    collegePerformanceResult.error,
    firstResults.error,
    collegesResult.error,
    testsResult.error,
  ]) {
    if (error) {
      console.error("Admin results query failed", { code: error.code });
      loadError =
        "Results could not be loaded. Apply the Results Management migration and verify Super Admin access.";
      break;
    }
  }
  if (!loadError && (!summary.success || !collegePerformance.success || !firstRows.success)) {
    console.error("Admin results query returned an unexpected data shape");
    loadError = "The results response was invalid. Please retry.";
  }

  let results = firstRows.success ? firstRows.data : [];
  const totalCount = results[0]?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  if (!loadError && page > 1) {
    const pageResult = await queryResults(supabase, filters, page);
    if (pageResult.error) {
      console.error("Admin result page query failed", {
        code: pageResult.error.code,
      });
      loadError = "This result page could not be loaded. Please retry.";
    } else {
      const parsedRows = adminResultListRowSchema
        .array()
        .safeParse(pageResult.data ?? []);
      if (!parsedRows.success) {
        loadError = "The results response was invalid. Please retry.";
      } else {
        results = parsedRows.data;
      }
    }
  }

  const headingContent = (
    <>
      <PageHeading
        eyebrow="Assessment outcomes"
        title="Results & approvals"
        description="Review objective test submissions, approve or reject results, and publish approved scores to students."
      />
      {loadError && <DashboardError message={loadError} />}
    </>
  );

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      {headingContent}
      {!loadError && summary.success && collegePerformance.success && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Total submissions"
              value={summary.data.total_submissions}
              description="All recorded test submissions"
              icon={FileCheck2}
              tone="navy"
            />
            <StatCard
              label="Pending approval"
              value={summary.data.pending_approval}
              description="Awaiting administrator review"
              icon={Clock3}
              tone="amber"
            />
            <StatCard
              label="Approved results"
              value={summary.data.approved_results}
              description="Approved, including published results"
              icon={CheckCircle2}
              tone="green"
            />
            <StatCard
              label="Published results"
              value={summary.data.published_results}
              description="Visible to students"
              icon={ShieldCheck}
              tone="cyan"
            />
            <StatCard
              label="Average score"
              value={`${summary.data.average_score.toFixed(2)}%`}
              description="Average percentage across submissions"
              icon={Award}
              tone="blue"
            />
            <StatCard
              label="Highest score"
              value={`${summary.data.highest_score.toFixed(2)}%`}
              description="Highest submission percentage"
              icon={Award}
              tone="navy"
            />
          </div>

          <Panel
            title="College-wise performance"
            description="Average and highest percentage across recorded submissions."
            className="mb-6"
          >
            {collegePerformance.data.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">College</th>
                      <th className="px-3 py-2 font-semibold">Submissions</th>
                      <th className="px-3 py-2 font-semibold">Average</th>
                      <th className="px-3 py-2 font-semibold">Highest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {collegePerformance.data.map((college) => (
                      <tr key={college.college_id ?? "unassigned"}>
                        <td className="px-3 py-3 font-medium text-[#0A1F44]">
                          {college.college_name}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {college.submissions}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {college.average_score?.toFixed(2) ?? "0.00"}%
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {college.highest_score?.toFixed(2) ?? "0.00"}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="No college results yet"
                description="College performance appears after students submit examinations."
                icon={Building2}
              />
            )}
          </Panel>

          <ResultsManager
            results={results}
            totalCount={totalCount}
            page={page}
            totalPages={totalPages}
            filters={filters}
            colleges={(collegesResult.data ?? []).map((college) => ({
              id: college.id,
              name: college.name,
            }))}
            tests={(testsResult.data ?? []).map((test) => ({
              id: test.id,
              name: test.title,
            }))}
          />
        </>
      )}
    </DashboardShell>
  );
}
