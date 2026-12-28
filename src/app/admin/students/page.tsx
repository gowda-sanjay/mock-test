import Link from "next/link";
import {
  Download,
  GraduationCap,
  UserCheck,
  UserRound,
  UserX,
} from "lucide-react";
import {
  DashboardError,
  EmptyState,
  formatDate,
  PageHeading,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { studentFiltersSchema } from "@/lib/validations/student-management";

const PAGE_SIZE = 20;

type StudentSearchParams = {
  search?: string | string[];
  collegeId?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function pageHref(
  page: number,
  filters: { search: string; collegeId?: string; status: string },
) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.collegeId) params.set("collegeId", filters.collegeId);
  if (filters.status !== "all") params.set("status", filters.status);
  params.set("page", String(page));
  return `/admin/students?${params.toString()}`;
}

function escapeSearchTerm(value: string) {
  return value.replace(/[\\\"%_]/g, "\\$&");
}

function displayCgpa(value: number | string | null) {
  return value === null ? "—" : Number(value).toFixed(2);
}

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<StudentSearchParams>;
}) {
  const [{ profile, supabase }, rawSearchParams] = await Promise.all([
    requireProfile("super_admin"),
    searchParams,
  ]);
  const parsedFilters = studentFiltersSchema.safeParse({
    search: firstValue(rawSearchParams.search),
    collegeId: firstValue(rawSearchParams.collegeId),
    status: firstValue(rawSearchParams.status) || "all",
    page: firstValue(rawSearchParams.page) || "1",
  });
  const filters = parsedFilters.success
    ? parsedFilters.data
    : { search: "", collegeId: undefined, status: "all" as const, page: 1 };

  const searchTerm = filters.search.replace(/[\u0000-\u001f\u007f]/g, "");
  const createStudentsQuery = () => {
    let query = supabase
      .from("profiles")
      .select(
        "id, full_name, contact_number, email, college_id, qualification, department, semester, cgpa, address, gender, is_active, created_at",
        { count: "exact" },
      )
      .eq("role", "student")
      .order("created_at", { ascending: false });

    if (filters.search && searchTerm) {
      const escaped = escapeSearchTerm(searchTerm);
      query = query.or(
        `full_name.ilike."%${escaped}%",email.ilike."%${escaped}%",contact_number.ilike."%${escaped}%"`,
      );
    } else if (filters.search) {
      query = query.eq("id", "00000000-0000-0000-0000-000000000000");
    }
    if (filters.collegeId) {
      query = query.eq("college_id", filters.collegeId);
    }
    if (filters.status === "active") {
      query = query.eq("is_active", true);
    } else if (filters.status === "inactive") {
      query = query.eq("is_active", false);
    }
    return query;
  };

  const [firstResult, collegesResult, activeCount, inactiveCount, totalCount] =
    await Promise.all([
      createStudentsQuery().range(
        (filters.page - 1) * PAGE_SIZE,
        filters.page * PAGE_SIZE - 1,
      ),
      supabase
        .from("colleges")
        .select("id, name, is_active")
        .order("name", { ascending: true })
        .range(0, 999),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "student")
        .eq("is_active", true),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "student")
        .eq("is_active", false),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "student"),
    ]);

  const filteredCount = firstResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const studentsResult = page === filters.page
    ? firstResult
    : await createStudentsQuery().range(
        (page - 1) * PAGE_SIZE,
        page * PAGE_SIZE - 1,
      );

  const loadError =
    studentsResult.error ??
    collegesResult.error ??
    activeCount.error ??
    inactiveCount.error ??
    totalCount.error;
  if (loadError) {
    console.error("Student management query failed", { code: loadError.code });
  }

  const colleges = collegesResult.data ?? [];
  const collegeNames = new Map(
    colleges.map((college) => [college.id, college.name]),
  );
  const students = studentsResult.data ?? [];
  const exportParams = new URLSearchParams();
  if (filters.search) exportParams.set("search", filters.search);
  if (filters.collegeId) exportParams.set("collegeId", filters.collegeId);
  if (filters.status !== "all") exportParams.set("status", filters.status);

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Administration"
        title="Student management"
        description="Search student accounts, review academic and contact details, and safely maintain profile information."
        action={
          <a
            href={`/api/admin/students/export?${exportParams.toString()}`}
            className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600"
          >
            <Download size={17} /> Export Excel
          </a>
        }
      />

      {loadError ? (
        <DashboardError message="Student records could not be loaded. Check the Supabase connection and Super Admin RLS policies." />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Registered students"
              value={totalCount.count ?? 0}
              description="All student profiles in the portal"
              icon={GraduationCap}
              tone="blue"
            />
            <StatCard
              label="Active students"
              value={activeCount.count ?? 0}
              description="Accounts currently allowed to sign in"
              icon={UserCheck}
              tone="green"
            />
            <StatCard
              label="Inactive students"
              value={inactiveCount.count ?? 0}
              description="Accounts blocked from portal access"
              icon={UserX}
              tone="amber"
            />
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,.025)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-bold text-[#0A1F44]">Student directory</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {filteredCount} matching {filteredCount === 1 ? "student" : "students"}
                  {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
                </p>
              </div>
            </div>

            <form
              method="get"
              action="/admin/students"
              className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_minmax(180px,.8fr)_minmax(150px,.6fr)_auto_auto] sm:px-6"
            >
              <label className="relative block">
                <span className="sr-only">Search students</span>
                <UserRound
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  name="search"
                  defaultValue={filters.search}
                  maxLength={120}
                  placeholder="Name, email or phone"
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
                <span className="sr-only">Filter by account status</span>
                <select
                  name="status"
                  defaultValue={filters.status}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              <button
                type="submit"
                className="rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#123b70]"
              >
                Apply filters
              </button>
              <Link
                href="/admin/students"
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Clear
              </Link>
            </form>

            {students.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Student</th>
                      <th className="px-4 py-3 font-semibold">Contact</th>
                      <th className="px-4 py-3 font-semibold">College</th>
                      <th className="px-4 py-3 font-semibold">Qualification / department</th>
                      <th className="px-4 py-3 font-semibold">Semester · CGPA</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Registered</th>
                      <th className="px-5 py-3 text-right font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((student) => (
                      <tr key={student.id} className="align-top hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-[#0A1F44]">
                            {student.full_name}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {student.email}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {student.contact_number || "—"}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {student.college_id
                            ? collegeNames.get(student.college_id) ?? "College unavailable"
                            : "Not assigned"}
                        </td>
                        <td className="px-4 py-4">
                          <p className="text-slate-700">
                            {student.qualification || "—"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {student.department || "No department"}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          <p>{student.semester || "—"}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            CGPA {displayCgpa(student.cgpa)}
                          </p>
                        </td>
                        <td className="px-4 py-4">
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
                        <td className="px-4 py-4 text-xs text-slate-500">
                          {formatDate(student.created_at)}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Link
                            href={`/admin/students/${student.id}`}
                            className="inline-flex items-center rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                          >
                            View / edit
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title={filters.search || filters.collegeId || filters.status !== "all"
                  ? "No students match these filters"
                  : "No students registered yet"}
                description="Try another name, email, college or account status."
                icon={GraduationCap}
              />
            )}

            {totalPages > 1 && (
              <nav
                aria-label="Student pages"
                className="flex items-center justify-between border-t border-slate-100 px-4 py-4 sm:px-6"
              >
                <p className="text-xs text-slate-500">
                  Page {page} of {totalPages}
                </p>
                <div className="flex gap-2">
                  <Link
                    href={pageHref(page - 1, filters)}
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
                    href={pageHref(page + 1, filters)}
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
        </>
      )}
    </DashboardShell>
  );
}
