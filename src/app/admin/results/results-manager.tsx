"use client";

import Link from "next/link";
import { ClipboardList, Download, Search } from "lucide-react";
import { EmptyState, formatDate } from "@/components/dashboard/dashboard-ui";
import type { z } from "zod";
import {
  adminResultListRowSchema,
  type ResultsFilters,
} from "@/lib/validations/results";

type ResultRow = z.infer<typeof adminResultListRowSchema>;

type Choice = { id: string; name: string };

function statusLabel(result: ResultRow) {
  if (result.is_published) return "Published";
  if (result.approval_status === "approved") return "Approved";
  if (result.approval_status === "rejected") return "Rejected";
  return "Pending approval";
}

function statusStyle(result: ResultRow) {
  if (result.is_published) return "bg-cyan-50 text-cyan-800";
  if (result.approval_status === "approved") return "bg-emerald-50 text-emerald-800";
  if (result.approval_status === "rejected") return "bg-red-50 text-red-700";
  return "bg-amber-50 text-amber-800";
}

function filterParams(filters: ResultsFilters) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.collegeId) params.set("collegeId", filters.collegeId);
  if (filters.testId) params.set("testId", filters.testId);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.status !== "all") params.set("status", filters.status);
  return params;
}

export function ResultsManager({
  results,
  totalCount,
  page,
  totalPages,
  filters,
  colleges,
  tests,
}: {
  results: ResultRow[];
  totalCount: number;
  page: number;
  totalPages: number;
  filters: ResultsFilters;
  colleges: Choice[];
  tests: Choice[];
}) {
  const exportParams = filterParams(filters);
  const exportHref = `/api/admin/results/export${exportParams.size ? `?${exportParams.toString()}` : ""}`;
  const pageHref = (nextPage: number) => {
    const params = filterParams(filters);
    params.set("page", String(nextPage));
    return `/admin/results?${params.toString()}`;
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,.025)]">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="font-bold text-[#0A1F44]">Result submissions</h2>
          <p className="mt-1 text-xs text-slate-500">
            {totalCount} {totalCount === 1 ? "result" : "results"}
            {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
          </p>
        </div>
        <a
          href={exportHref}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-[#2563eb] hover:bg-blue-50"
        >
          <Download size={16} /> Export Excel
        </a>
      </div>

      <form
        method="get"
        action="/admin/results"
        className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 xl:grid-cols-4 sm:px-6"
      >
        <label className="relative block sm:col-span-2 xl:col-span-1">
          <span className="sr-only">Search results</span>
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            name="search"
            defaultValue={filters.search}
            maxLength={120}
            placeholder="Student, email, or test"
            className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
          />
        </label>
        <label>
          <span className="sr-only">Filter by college</span>
          <select
            name="collegeId"
            defaultValue={filters.collegeId ?? ""}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          >
            <option value="">All colleges</option>
            {colleges.map((college) => (
              <option key={college.id} value={college.id}>
                {college.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by test</span>
          <select
            name="testId"
            defaultValue={filters.testId ?? ""}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          >
            <option value="">All tests</option>
            {tests.map((test) => (
              <option key={test.id} value={test.id}>
                {test.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by status</span>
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
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">Submitted from</span>
          <input
            type="date"
            name="dateFrom"
            defaultValue={filters.dateFrom ?? ""}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          />
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-slate-500">Submitted to</span>
          <input
            type="date"
            name="dateTo"
            defaultValue={filters.dateTo ?? ""}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
          />
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-2">
          <button
            type="submit"
            className="rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70]"
          >
            Apply filters
          </button>
          <Link
            href="/admin/results"
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Clear
          </Link>
        </div>
      </form>

      {results.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">College</th>
                <th className="px-4 py-3 font-semibold">Test</th>
                <th className="px-4 py-3 font-semibold">Submitted</th>
                <th className="px-4 py-3 font-semibold">Score</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 text-right font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map((result) => (
                <tr key={result.result_id} className="align-top hover:bg-slate-50/70">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-[#0A1F44]">{result.student_name}</p>
                    <p className="mt-1 text-xs text-slate-500">{result.student_email}</p>
                  </td>
                  <td className="px-4 py-4 text-slate-600">{result.college_name}</td>
                  <td className="max-w-xs px-4 py-4 font-medium text-slate-700">
                    {result.test_name}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                    {formatDate(result.submitted_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-slate-700">
                    <p>
                      {result.total_marks.toFixed(2)}
                      {result.max_marks === null ? "" : ` / ${result.max_marks.toFixed(2)}`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {result.percentage.toFixed(2)}%
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(result)}`}
                    >
                      {statusLabel(result)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link
                      href={`/admin/results/${result.result_id}`}
                      className="rounded-lg px-3 py-2 text-sm font-semibold text-[#3B82F6] hover:bg-blue-50"
                    >
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title={totalCount ? "No results match these filters" : "No results submitted yet"}
          description={
            totalCount
              ? "Adjust the search or filter criteria."
              : "Student submissions will appear here for administrator review."
          }
          icon={ClipboardList}
        />
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Result pages"
          className="flex items-center justify-between border-t border-slate-100 px-4 py-4 sm:px-6"
        >
          <p className="text-xs text-slate-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Link
              href={pageHref(page - 1)}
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
              href={pageHref(page + 1)}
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
