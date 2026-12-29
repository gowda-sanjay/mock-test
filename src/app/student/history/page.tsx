import Link from "next/link";
import { History } from "lucide-react";
import { PortalBrandBanner } from "@/components/branding/portal-branding";
import {
  DashboardError,
  EmptyState,
  formatDate,
  PageHeading,
  Panel,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { getRequestScheduleTimestamp } from "@/lib/tests/schedule-time";

const PAGE_SIZE = 10;

type StatusFilter = "all" | "submitted" | "in_progress";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDuration(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.max(0, Math.round(seconds % 60));
  if (minutes === 0) return `${remainingSeconds}s`;
  return `${minutes}m ${remainingSeconds}s`;
}

function historyHref(
  page: number,
  status: StatusFilter,
  search: string,
) {
  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (search) params.set("q", search);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/student/history?${query}` : "/student/history";
}

export default async function StudentHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    status?: string | string[];
    page?: string | string[];
  }>;
}) {
  const { profile, supabase } = await requireProfile("student");
  const params = await searchParams;
  const rawStatus = firstParam(params.status);
  const statusFilter: StatusFilter =
    rawStatus === "submitted" || rawStatus === "in_progress"
      ? rawStatus
      : "all";
  const search = (firstParam(params.q) ?? "").trim();
  const parsedPage = Number.parseInt(firstParam(params.page) ?? "1", 10);
  const requestedPage = Number.isFinite(parsedPage) ? parsedPage : 1;
  const now = await getRequestScheduleTimestamp();

  let attempts: Array<{
    id: string;
    test_id: string;
    attempt_number: number;
    started_at: string;
    submitted_at: string | null;
    expires_at: string;
    submitted: boolean;
  }> = [];
  let tests: Array<{ id: string; title: string }> = [];
  let results: Array<{
    id: string;
    attempt_id: string;
    total_marks: number;
    percentage: number;
    time_taken_seconds: number | null;
    approval_status: string;
  }> = [];
  let publications: Array<{ result_id: string; published_at: string }> = [];
  let hasLoadError = false;

  try {
    const attemptsResult = await supabase
      .from("test_attempts")
      .select(
        "id, test_id, attempt_number, started_at, submitted_at, expires_at, submitted",
      )
      .eq("student_id", profile.id)
      .order("started_at", { ascending: false })
      .limit(100);

    attempts = attemptsResult.data ?? [];
    if (attemptsResult.error) {
      hasLoadError = true;
      console.error("Student attempt history query failed", {
        code: attemptsResult.error.code,
      });
    }

    const attemptIds = attempts.map((attempt) => attempt.id);
    const testIds = [...new Set(attempts.map((attempt) => attempt.test_id))];
    const [testsResult, resultsResult] = await Promise.all([
      testIds.length
        ? supabase.from("tests").select("id, title").in("id", testIds)
        : Promise.resolve({ data: [], error: null }),
      attemptIds.length
        ? supabase
            .from("results")
            .select(
              "id, attempt_id, total_marks, percentage, time_taken_seconds, approval_status",
            )
            .eq("student_id", profile.id)
            .eq("approval_status", "approved")
            .in("attempt_id", attemptIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    tests = testsResult.data ?? [];
    results = resultsResult.data ?? [];
    if (testsResult.error || resultsResult.error) {
      hasLoadError = true;
      console.error("Student history detail query failed", {
        testsCode: testsResult.error?.code,
        resultsCode: resultsResult.error?.code,
      });
    }

    const resultIds = results.map((result) => result.id);
    const publicationsResult = resultIds.length
      ? await supabase
          .from("result_publications")
          .select("result_id, published_at")
          .in("result_id", resultIds)
      : { data: [], error: null };
    publications = publicationsResult.data ?? [];
    if (publicationsResult.error) {
      hasLoadError = true;
      console.error("Student history publication query failed", {
        code: publicationsResult.error.code,
      });
    }
  } catch {
    hasLoadError = true;
    console.error("Student history query failed unexpectedly");
  }

  const testById = new Map(tests.map((test) => [test.id, test.title]));
  const resultByAttempt = new Map(
    results.map((result) => [result.attempt_id, result]),
  );
  const publicationByResult = new Map(
    publications.map((publication) => [
      publication.result_id,
      publication.published_at,
    ]),
  );

  const filteredAttempts = attempts.filter((attempt) => {
    const testTitle = testById.get(attempt.test_id) ?? "";
    const matchesSearch =
      !search ||
      testTitle.toLowerCase().includes(search.toLowerCase()) ||
      `attempt ${attempt.attempt_number}`.includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "submitted" && attempt.submitted) ||
      (statusFilter === "in_progress" && !attempt.submitted);
    return matchesSearch && matchesStatus;
  });
  const pageCount = Math.max(
    1,
    Math.ceil(filteredAttempts.length / PAGE_SIZE),
  );
  const page = Math.min(Math.max(requestedPage, 1), pageCount);
  const pageAttempts = filteredAttempts.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  return (
    <DashboardShell
      portal="student"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="My assessments"
        title="Test history"
        description="Review your own assessment attempts and approved published results."
      />
      <PortalBrandBanner />

      {hasLoadError ? (
        <DashboardError message="Test history could not be loaded. Please retry." />
      ) : attempts.length === 0 ? (
        <EmptyState
          title="No test history yet"
          description="Your assessment attempts will appear here after you begin a test."
          icon={History}
        />
      ) : (
        <>
          <Panel title="Attempt history" description="Latest 100 attempts">
            <form method="get" className="mb-5 grid gap-3 sm:grid-cols-[1fr_180px_auto]">
              <label className="text-sm font-medium text-slate-700">
                Search test or attempt
                <input
                  name="q"
                  defaultValue={search}
                  placeholder="Test title or attempt number"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Status
                <select
                  name="status"
                  defaultValue={statusFilter}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="all">All attempts</option>
                  <option value="submitted">Submitted</option>
                  <option value="in_progress">In progress / expired</option>
                </select>
              </label>
              <button
                type="submit"
                className="self-end rounded-lg bg-[#3B82F6] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600"
              >
                Apply
              </button>
            </form>

            {filteredAttempts.length === 0 ? (
              <EmptyState
                title="No matching attempts"
                description="Try another test title, attempt number, or status."
                icon={History}
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-3 font-semibold">Test</th>
                        <th className="px-3 py-3 font-semibold">Attempt</th>
                        <th className="px-3 py-3 font-semibold">Started</th>
                        <th className="px-3 py-3 font-semibold">Submitted</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                        <th className="px-3 py-3 font-semibold">Duration</th>
                        <th className="px-3 py-3 font-semibold">Published result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pageAttempts.map((attempt) => {
                        const result = resultByAttempt.get(attempt.id);
                        const publishedAt =
                          result &&
                          publicationByResult.has(result.id)
                            ? publicationByResult.get(result.id)
                            : null;
                        const submittedDuration =
                          attempt.submitted_at &&
                          new Date(attempt.submitted_at).getTime() -
                            new Date(attempt.started_at).getTime() >=
                            0
                            ? Math.floor(
                                (new Date(attempt.submitted_at).getTime() -
                                  new Date(attempt.started_at).getTime()) /
                                  1000,
                              )
                            : null;
                        const duration =
                          result?.time_taken_seconds ?? submittedDuration;
                        const expired =
                          !attempt.submitted &&
                          new Date(attempt.expires_at).getTime() < now;
                        const status = attempt.submitted
                          ? "Submitted"
                          : expired
                            ? "Expired"
                            : "In progress";
                        return (
                          <tr key={attempt.id}>
                            <td className="px-3 py-4 font-semibold text-[#0A1F44]">
                              {testById.get(attempt.test_id) ??
                                "Assessment details unavailable"}
                            </td>
                            <td className="px-3 py-4 text-slate-600">
                              Attempt {attempt.attempt_number}
                            </td>
                            <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                              {formatDate(attempt.started_at)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                              {formatDate(attempt.submitted_at)}
                            </td>
                            <td className="px-3 py-4">
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                  attempt.submitted
                                    ? "bg-emerald-50 text-emerald-800"
                                    : expired
                                      ? "bg-amber-50 text-amber-800"
                                      : "bg-blue-50 text-blue-800"
                                }`}
                              >
                                {status}
                              </span>
                            </td>
                            <td className="px-3 py-4 text-slate-600">
                              {formatDuration(duration)}
                            </td>
                            <td className="px-3 py-4">
                              {result && publishedAt ? (
                                <div>
                                  <p className="font-semibold text-[#0A1F44]">
                                    {Number(result.total_marks).toFixed(2)} ·{" "}
                                    {Number(result.percentage).toFixed(2)}%
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    Published {formatDate(publishedAt)}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-500">
                                  Not published
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="mt-5 flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-500">
                    Page {page} of {pageCount}
                  </span>
                  <div className="flex gap-2">
                    {page > 1 ? (
                      <Link
                        href={historyHref(page - 1, statusFilter, search)}
                        className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Previous
                      </Link>
                    ) : null}
                    {page < pageCount ? (
                      <Link
                        href={historyHref(page + 1, statusFilter, search)}
                        className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Next
                      </Link>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </Panel>
          <p className="mt-4 text-xs text-slate-500">
            Only your own attempts are shown. Published result details appear only
            when your result is approved and published.
          </p>
        </>
      )}
    </DashboardShell>
  );
}
