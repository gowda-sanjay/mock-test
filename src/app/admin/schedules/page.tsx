import Link from "next/link";
import { CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";
import {
  DashboardError,
  PageHeading,
  Panel,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";

const PAGE_SIZE = 25;
const scheduleStatuses = [
  "all",
  "draft",
  "scheduled",
  "published",
  "active",
  "completed",
  "archived",
] as const;

const optionalDateSchema = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.iso.date().optional(),
);

const scheduleFiltersSchema = z
  .object({
    status: z.enum(scheduleStatuses).catch("all"),
    startFrom: optionalDateSchema,
    startTo: optionalDateSchema,
    page: z.coerce.number().int().min(1).max(1_000_000).catch(1),
  })
  .superRefine((filters, context) => {
    if (
      filters.startFrom &&
      filters.startTo &&
      filters.startFrom > filters.startTo
    ) {
      context.addIssue({
        code: "custom",
        path: ["startTo"],
        message: "The end date must be on or after the start date.",
      });
    }
  });

type ScheduleSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatUtcDate(value: string | null) {
  if (!value) return "Not set";
  return `${new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}

function nextUtcDate(date: string) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString();
}

function statusLabel(status: string) {
  switch (status) {
    case "draft":
      return "Draft";
    case "scheduled":
      return "Scheduled";
    case "active":
      return "Active";
    case "published":
      return "Published";
    case "completed":
      return "Completed";
    case "archived":
      return "Archived";
    default:
      return status;
  }
}

function statusStyle(status: string) {
  switch (status) {
    case "draft":
      return "bg-slate-100 text-slate-700";
    case "scheduled":
      return "bg-cyan-50 text-cyan-800";
    case "active":
      return "bg-emerald-50 text-emerald-700";
    case "published":
      return "bg-blue-50 text-blue-800";
    case "completed":
      return "bg-violet-50 text-violet-800";
    default:
      return "bg-amber-50 text-amber-800";
  }
}

export default async function ScheduleTestsPage({
  searchParams,
}: {
  searchParams: Promise<ScheduleSearchParams>;
}) {
  const [{ profile, supabase }, params] = await Promise.all([
    requireProfile("super_admin"),
    searchParams,
  ]);
  const parsedFilters = scheduleFiltersSchema.safeParse({
    status: first(params.status) ?? "all",
    startFrom: first(params.startFrom),
    startTo: first(params.startTo),
    page: first(params.page) ?? "1",
  });
  const filters = parsedFilters.success
    ? parsedFilters.data
    : { status: "all" as const, startFrom: undefined, startTo: undefined, page: 1 };

  const createQuery = () => {
    let query = supabase
      .from("tests")
      .select(
        "id, title, test_type, status, start_at, end_at, duration_minutes, all_colleges",
        { count: "exact" },
      )
      .order("start_at", { ascending: true, nullsFirst: true })
      .order("title", { ascending: true });

    if (filters.status !== "all") {
      query = query.eq("status", filters.status);
    }
    if (filters.startFrom) {
      query = query.gte("start_at", `${filters.startFrom}T00:00:00.000Z`);
    }
    if (filters.startTo) {
      query = query.lt("start_at", nextUtcDate(filters.startTo));
    }
    return query;
  };

  const firstResult = await createQuery().range(
    (filters.page - 1) * PAGE_SIZE,
    filters.page * PAGE_SIZE - 1,
  );
  const totalCount = firstResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const testsResult =
    page === filters.page
      ? firstResult
      : await createQuery().range(
          (page - 1) * PAGE_SIZE,
          page * PAGE_SIZE - 1,
        );

  if (testsResult.error) {
    console.error(
      `Schedule tests query failed: ${JSON.stringify({
        code: testsResult.error.code,
        message: testsResult.error.message,
      })}`,
    );
  }

  const tests = testsResult.data ?? [];
  const queryParams = new URLSearchParams();
  if (filters.status !== "all") queryParams.set("status", filters.status);
  if (filters.startFrom) queryParams.set("startFrom", filters.startFrom);
  if (filters.startTo) queryParams.set("startTo", filters.startTo);
  const pageHref = (targetPage: number) => {
    const nextParams = new URLSearchParams(queryParams);
    nextParams.set("page", String(targetPage));
    return `/admin/schedules?${nextParams.toString()}`;
  };

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Assessment delivery"
        title="Schedule tests"
        description="Review test schedules and update eligible assessments using the existing Test Management editor."
        action={
          <Link
            href="/admin/tests"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CalendarClock size={16} /> Manage tests
          </Link>
        }
      />

      <Panel
        title="Schedule filters"
        description="Date filters use the scheduled start date in UTC."
        className="mb-6"
      >
        <form
          method="get"
          action="/admin/schedules"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <label>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Status
            </span>
            <select
              name="status"
              defaultValue={filters.status}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="active">Active</option>
              <option value="published">Published</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Start date from (UTC)
            </span>
            <input
              type="date"
              name="startFrom"
              defaultValue={filters.startFrom}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
            />
          </label>
          <label>
            <span className="mb-1 block text-xs font-medium text-slate-500">
              Start date to (UTC)
            </span>
            <input
              type="date"
              name="startTo"
              defaultValue={filters.startTo}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600"
            >
              Apply
            </button>
            <Link
              href="/admin/schedules"
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear
            </Link>
          </div>
        </form>
      </Panel>

      {!parsedFilters.success && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {parsedFilters.error.issues[0]?.message ??
            "Schedule filters are invalid. Clear them and try again."}
        </div>
      )}

      {testsResult.error ? (
        <DashboardError message="Schedule data could not be loaded. Verify the Super Admin session and existing Test Management RLS policies, then retry." />
      ) : (
        <Panel
          title="Tests and schedules"
          description={`${totalCount.toLocaleString()} tests in the selected view. Schedule changes use the existing test editor and preserve college targeting and question assignments.`}
        >
          {tests.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-3 font-semibold">Test</th>
                      <th className="px-3 py-3 font-semibold">Status</th>
                      <th className="px-3 py-3 font-semibold">Starts (UTC)</th>
                      <th className="px-3 py-3 font-semibold">Ends (UTC)</th>
                      <th className="px-3 py-3 font-semibold">Audience</th>
                      <th className="px-3 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tests.map((test) => (
                      <tr key={test.id} className="align-top">
                        <td className="px-3 py-4">
                          <p className="font-semibold text-[#0A1F44]">
                            {test.title}
                          </p>
                          <p className="mt-1 text-xs capitalize text-slate-500">
                            {test.test_type} · {test.duration_minutes} minutes
                          </p>
                        </td>
                        <td className="px-3 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(test.status)}`}
                          >
                            {statusLabel(test.status)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                          {formatUtcDate(test.start_at)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                          {formatUtcDate(test.end_at)}
                        </td>
                        <td className="px-3 py-4 text-slate-600">
                          {test.all_colleges
                            ? "All colleges"
                            : "Selected colleges"}
                        </td>
                        <td className="px-3 py-4 text-right">
                          <Link
                            href={`/admin/tests/${test.id}`}
                            className="inline-flex whitespace-nowrap rounded-lg border border-[#3B82F6] px-3 py-2 text-xs font-semibold text-[#2563eb] hover:bg-blue-50"
                          >
                            {test.test_type === "scheduled"
                              ? "Edit schedule"
                              : "Configure test"}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-500">
                  Page {page} of {totalPages}
                </p>
                <div className="flex gap-2">
                  <Link
                    aria-disabled={page <= 1}
                    tabIndex={page <= 1 ? -1 : undefined}
                    href={pageHref(Math.max(1, page - 1))}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm font-semibold ${
                      page <= 1
                        ? "pointer-events-none border-slate-200 text-slate-300"
                        : "border-slate-300 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <ChevronLeft size={16} /> Previous
                  </Link>
                  <Link
                    aria-disabled={page >= totalPages}
                    tabIndex={page >= totalPages ? -1 : undefined}
                    href={pageHref(Math.min(totalPages, page + 1))}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm font-semibold ${
                      page >= totalPages
                        ? "pointer-events-none border-slate-200 text-slate-300"
                        : "border-slate-300 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Next <ChevronRight size={16} />
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">
              No tests match these filters.
            </p>
          )}
        </Panel>
      )}
    </DashboardShell>
  );
}
