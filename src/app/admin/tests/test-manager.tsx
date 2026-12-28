"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { EmptyState } from "@/components/dashboard/dashboard-ui";
import {
  deleteDraftTestAction,
  duplicateTestAction,
  setTestStatusAction,
} from "./actions";

export type TestListItem = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  test_type: "instant" | "scheduled";
  status: string;
  duration_minutes: number;
  start_at: string | null;
  end_at: string | null;
  passing_percentage: number;
  all_colleges: boolean;
  created_at: string;
  question_count: number;
  total_marks: number;
  college_count: number;
};

function statusLabel(status: string) {
  switch (status) {
    case "draft":
      return "Draft";
    case "scheduled":
      return "Scheduled";
    case "published":
    case "active":
      return "Published";
    case "completed":
      return "Completed";
    case "archived":
      return "Inactive";
    default:
      return status;
  }
}

function statusStyle(status: string) {
  if (status === "draft") return "bg-slate-100 text-slate-700";
  if (status === "scheduled") return "bg-cyan-50 text-cyan-800";
  if (status === "published" || status === "active") {
    return "bg-emerald-50 text-emerald-700";
  }
  if (status === "completed") return "bg-blue-50 text-blue-700";
  return "bg-amber-50 text-amber-800";
}

function formatUtcDate(value: string | null) {
  if (!value) return "—";
  return `${new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}

export function TestManager({
  tests,
  totalCount,
  page,
  totalPages,
  search,
  status,
}: {
  tests: TestListItem[];
  totalCount: number;
  page: number;
  totalPages: number;
  search: string;
  status: string;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function runMutation(
    testId: string,
    action: () => Promise<{
      success: boolean;
      message: string;
      href?: string;
    }>,
  ) {
    setPendingId(testId);
    setNotice(null);
    try {
      const result = await action();
      setNotice({ success: result.success, message: result.message });
      if (result.href) {
        router.push(result.href);
      } else if (result.success) {
        router.refresh();
      }
    } catch {
      setNotice({
        success: false,
        message: "The test action could not be completed. Please try again.",
      });
    } finally {
      setPendingId(null);
    }
  }

  function confirmAction(message: string) {
    return window.confirm(message);
  }

  const pagesHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (status !== "all") params.set("status", status);
    params.set("page", String(nextPage));
    return `/admin/tests?${params.toString()}`;
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,.025)]">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="font-bold text-[#0A1F44]">Test directory</h2>
          <p className="mt-1 text-xs text-slate-500">
            {totalCount} {totalCount === 1 ? "test" : "tests"}
            {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
          </p>
        </div>
        <Link
          href="/admin/tests/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600"
        >
          <Plus size={17} /> Create test
        </Link>
      </div>

      <form
        method="get"
        action="/admin/tests"
        className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-[minmax(220px,1fr)_minmax(150px,.45fr)_auto_auto] sm:px-6"
      >
        <label className="relative block">
          <span className="sr-only">Search tests</span>
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            name="search"
            defaultValue={search}
            maxLength={120}
            placeholder="Search test title"
            className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
          />
        </label>
        <label>
          <span className="sr-only">Filter by test status</span>
          <select
            name="status"
            defaultValue={status}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          >
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <button
          type="submit"
          className="rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70]"
        >
          Apply filters
        </button>
        <Link
          href="/admin/tests"
          className="rounded-lg border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50"
        >
          Clear
        </Link>
      </form>

      {notice && (
        <div
          role={notice.success ? "status" : "alert"}
          className={`mx-4 mt-4 rounded-lg px-4 py-3 text-sm sm:mx-6 ${
            notice.success
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {notice.message}
        </div>
      )}

      {tests.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3 font-semibold">Test</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Questions / marks</th>
                <th className="px-4 py-3 font-semibold">Schedule</th>
                <th className="px-4 py-3 font-semibold">Eligibility</th>
                <th className="px-6 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tests.map((test) => {
                const pending = pendingId === test.id;
                const canPublish =
                  test.status === "draft" || test.status === "archived";
                const canDeactivate = [
                  "published",
                  "active",
                  "scheduled",
                ].includes(test.status);
                return (
                  <tr key={test.id} className="align-top hover:bg-slate-50/70">
                    <td className="max-w-sm px-6 py-4">
                      <Link
                        href={`/admin/tests/${test.id}`}
                        className="font-semibold text-[#0A1F44] hover:text-[#3B82F6]"
                      >
                        {test.title}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {test.category || "Assessment"}
                        {test.description ? ` · ${test.description}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {test.test_type === "scheduled" ? "Scheduled" : "Instant"}{" "}
                        · {test.duration_minutes} minutes · pass{" "}
                        {test.passing_percentage}%
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(
                          test.status,
                        )}`}
                      >
                        {statusLabel(test.status)}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-700">
                      <p>{test.question_count} questions</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {test.total_marks.toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}{" "}
                        total marks
                      </p>
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {test.test_type === "scheduled" ? (
                        <span className="inline-flex items-start gap-1.5">
                          <CalendarClock
                            size={15}
                            className="mt-0.5 shrink-0 text-slate-400"
                          />
                          <span>
                            {formatUtcDate(test.start_at)}
                            <span className="mt-1 block text-xs text-slate-400">
                              to {formatUtcDate(test.end_at)}
                            </span>
                          </span>
                        </span>
                      ) : (
                        "Available on publish"
                      )}
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {test.all_colleges
                        ? "All active colleges"
                        : `${test.college_count} selected`}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        <Link
                          href={`/admin/tests/${test.id}`}
                          aria-label={`Preview ${test.title}`}
                          title="Preview test"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#3B82F6]"
                        >
                          <Eye size={17} />
                        </Link>
                        <Link
                          href={`/admin/tests/${test.id}`}
                          aria-label={`Edit ${test.title}`}
                          title="Edit test"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#3B82F6]"
                        >
                          <Pencil size={17} />
                        </Link>
                        <button
                          type="button"
                          aria-label={`Duplicate ${test.title}`}
                          title="Duplicate as draft"
                          disabled={pending}
                          onClick={() =>
                            void runMutation(test.id, () =>
                              duplicateTestAction(test.id),
                            )
                          }
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#3B82F6] disabled:opacity-50"
                        >
                          <Copy size={16} />
                        </button>
                        {canPublish && (
                          <button
                            type="button"
                            title="Publish test"
                            disabled={pending}
                            onClick={() => {
                              if (
                                confirmAction(
                                  `Publish "${test.title}"? Students will be able to view it, subject to its schedule and access-code rules.`,
                                )
                              ) {
                                void runMutation(test.id, () =>
                                  setTestStatusAction(test.id, "published"),
                                );
                              }
                            }}
                            className="rounded-lg p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                          >
                            <Upload size={16} />
                          </button>
                        )}
                        {canDeactivate && (
                          <>
                            <button
                              type="button"
                              title="Mark test completed"
                              disabled={pending}
                              onClick={() => {
                                if (
                                  confirmAction(
                                    `Mark "${test.title}" as completed? Students with attempts in progress must finish first.`,
                                  )
                                ) {
                                  void runMutation(test.id, () =>
                                    setTestStatusAction(test.id, "completed"),
                                  );
                                }
                              }}
                              className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                            >
                              <CheckCircle2 size={16} />
                            </button>
                            <button
                              type="button"
                              title="Deactivate test"
                              disabled={pending}
                              onClick={() => {
                                if (
                                  confirmAction(
                                    `Deactivate "${test.title}"? New attempts will no longer be accepted.`,
                                  )
                                ) {
                                  void runMutation(test.id, () =>
                                    setTestStatusAction(test.id, "inactive"),
                                  );
                                }
                              }}
                              className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-50"
                            >
                              <Archive size={16} />
                            </button>
                          </>
                        )}
                        {test.status === "draft" && (
                          <button
                            type="button"
                            aria-label={`Delete draft ${test.title}`}
                            title="Delete draft"
                            disabled={pending}
                            onClick={() => {
                              if (
                                confirmAction(
                                  `Delete draft "${test.title}"? This cannot be undone.`,
                                )
                              ) {
                                void runMutation(test.id, () =>
                                  deleteDraftTestAction(test.id),
                                );
                              }
                            }}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title={totalCount ? "No tests match these filters" : "No tests created yet"}
          description={
            totalCount
              ? "Adjust the search or status filter."
              : "Create a test and select questions from the Question Bank."
          }
          icon={ClipboardCheck}
        />
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Test pages"
          className="flex items-center justify-between border-t border-slate-100 px-4 py-4 sm:px-6"
        >
          <p className="text-xs text-slate-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Link
              href={pagesHref(page - 1)}
              aria-disabled={page <= 1}
              tabIndex={page <= 1 ? -1 : undefined}
              className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                page <= 1
                  ? "pointer-events-none border-slate-200 text-slate-300"
                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Previous
            </Link>
            <Link
              href={pagesHref(page + 1)}
              aria-disabled={page >= totalPages}
              tabIndex={page >= totalPages ? -1 : undefined}
              className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                page >= totalPages
                  ? "pointer-events-none border-slate-200 text-slate-300"
                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Next
            </Link>
          </div>
        </nav>
      )}
    </section>
  );
}
