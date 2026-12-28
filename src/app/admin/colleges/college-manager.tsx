"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Building2,
  Eye,
  Pencil,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  UsersRound,
} from "lucide-react";
import { toggleCollegeStatusAction } from "./actions";
import { CollegeForm } from "./college-form";

export type CollegeListItem = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  is_active: boolean;
  created_at: string;
  student_count: number;
};

function displayDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

export function CollegeManager({ colleges }: { colleges: CollegeListItem[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [editingCollege, setEditingCollege] = useState<CollegeListItem | null>(
    null,
  );
  const [showForm, setShowForm] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const filteredColleges = useMemo(() => {
    const query = search.trim().toLowerCase();
    return colleges.filter((college) => {
      const matchesSearch =
        !query ||
        [
          college.name,
          college.code,
          college.address,
          college.contact_email,
          college.contact_phone,
        ]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(query));
      const matchesStatus =
        status === "all" ||
        (status === "active" ? college.is_active : !college.is_active);
      return matchesSearch && matchesStatus;
    });
  }, [colleges, search, status]);

  async function toggleStatus(college: CollegeListItem) {
    const action = college.is_active ? "deactivate" : "activate";
    if (!window.confirm(`Are you sure you want to ${action} ${college.name}?`)) {
      return;
    }

    setPendingId(college.id);
    setMessage("");
    try {
      const result = await toggleCollegeStatusAction(college.id);
      setMessage(result.message);
      setIsError(!result.success);
      if (result.success) router.refresh();
    } catch {
      setMessage("College status could not be changed. Please try again.");
      setIsError(true);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <>
      <section className="rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,.025)]">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="font-bold text-[#0A1F44]">College directory</h2>
            <p className="mt-1 text-xs text-slate-500">
              {colleges.length} registered {colleges.length === 1 ? "college" : "colleges"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingCollege(null);
              setShowForm(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600"
          >
            <Plus size={17} /> Add college
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <label className="relative block flex-1">
            <span className="sr-only">Search colleges</span>
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, code or contact"
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label className="text-sm">
            <span className="sr-only">Filter by status</span>
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as "all" | "active" | "inactive")
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6] sm:w-40"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        </div>

        {message && (
          <div
            role={isError ? "alert" : "status"}
            className={`mx-4 mt-4 rounded-lg px-4 py-3 text-sm sm:mx-6 ${
              isError
                ? "border border-red-200 bg-red-50 text-red-800"
                : "border border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {message}
          </div>
        )}

        {filteredColleges.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-semibold">College</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Students</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredColleges.map((college) => (
                  <tr key={college.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                          <Building2 size={18} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/admin/colleges/${college.id}`}
                            className="block truncate font-semibold text-[#0A1F44] hover:text-[#3B82F6]"
                          >
                            {college.name}
                          </Link>
                          <span className="text-xs text-slate-500">
                            Code: {college.code}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <p className="max-w-48 truncate text-slate-700">
                        {college.contact_email || "—"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {college.contact_phone || "No number"}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex items-center gap-1.5 text-slate-700">
                        <UsersRound size={15} className="text-slate-400" />
                        {college.student_count}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {displayDate(college.created_at)}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          college.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {college.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        <Link
                          href={`/admin/colleges/${college.id}`}
                          aria-label={`View ${college.name}`}
                          title="View details"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#3B82F6]"
                        >
                          <Eye size={17} />
                        </Link>
                        <button
                          type="button"
                          aria-label={`Edit ${college.name}`}
                          title="Edit college"
                          onClick={() => {
                            setEditingCollege(college);
                            setShowForm(true);
                          }}
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#3B82F6]"
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          type="button"
                          aria-label={`${college.is_active ? "Deactivate" : "Activate"} ${college.name}`}
                          title={college.is_active ? "Deactivate college" : "Activate college"}
                          disabled={pendingId === college.id}
                          onClick={() => toggleStatus(college)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {college.is_active ? (
                            <ToggleRight size={18} className="text-emerald-600" />
                          ) : (
                            <ToggleLeft size={18} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400">
              <Building2 size={22} />
            </span>
            <h3 className="mt-4 font-semibold text-slate-800">
              {colleges.length ? "No colleges match this search" : "No colleges added yet"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {colleges.length
                ? "Try a different college name, code or status filter."
                : "Add your first college to manage student registration access."}
            </p>
          </div>
        )}
      </section>

      {showForm && (
        <CollegeForm
          key={editingCollege?.id ?? "new"}
          college={editingCollege}
          onClose={() => setShowForm(false)}
        />
      )}
    </>
  );
}
