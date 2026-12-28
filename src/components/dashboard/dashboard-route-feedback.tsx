"use client";

import { LoaderCircle, RefreshCw } from "lucide-react";

export function DashboardLoading({ portal }: { portal: "admin" | "student" }) {
  return (
    <div className="min-h-screen animate-pulse bg-[#FAFAFA]">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white p-5 md:block">
        <div className="mb-9 h-11 w-44 rounded-xl bg-slate-100" />
        <div className="space-y-3">
          {Array.from({ length: portal === "admin" ? 10 : 5 }, (_, index) => (
            <div key={index} className="h-10 rounded-xl bg-slate-100" />
          ))}
        </div>
      </aside>
      <div className="md:pl-64">
        <header className="flex h-[72px] items-center justify-between border-b border-slate-200 bg-white px-6">
          <span className="text-sm font-medium text-slate-500">
            Loading {portal} workspace
          </span>
          <span className="grid size-10 place-items-center rounded-full bg-slate-100">
            <LoaderCircle className="animate-spin text-[#3B82F6]" size={18} />
          </span>
        </header>
        <main className="mx-auto max-w-[1500px] p-4 sm:p-7 lg:p-9">
          <div className="mb-7 h-24 max-w-lg rounded-2xl bg-slate-100" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: portal === "admin" ? 6 : 5 }, (_, index) => (
              <div key={index} className="h-32 rounded-2xl border border-slate-200 bg-white" />
            ))}
          </div>
          <div className="mt-7 grid gap-6 xl:grid-cols-2">
            <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
            <div className="h-80 rounded-2xl border border-slate-200 bg-white" />
          </div>
        </main>
      </div>
    </div>
  );
}

export function DashboardRouteError({
  reset,
}: {
  reset: () => void;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#FAFAFA] px-5">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-amber-50 text-amber-700">
          <RefreshCw size={21} />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#0A1F44]">
          Dashboard could not be loaded
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Your dashboard data is temporarily unavailable. Check the Supabase
          connection and access policies, then try again.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600"
        >
          Try again
        </button>
      </section>
    </main>
  );
}
