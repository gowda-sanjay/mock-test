import Link from "next/link";
import {
  CalendarDays,
  CalendarClock,
  ClipboardCheck,
  FileQuestion,
} from "lucide-react";
import {
  DashboardError,
  PageHeading,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { testFiltersSchema } from "@/lib/validations/tests";
import { TestManager, type TestListItem } from "./test-manager";

const PAGE_SIZE = 20;

type PageSearchParams = {
  search?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TestsPage({
  searchParams,
}: {
  searchParams: Promise<PageSearchParams>;
}) {
  const [{ profile, supabase }, rawSearchParams] = await Promise.all([
    requireProfile("super_admin"),
    searchParams,
  ]);
  const parsedFilters = testFiltersSchema.safeParse({
    search: firstValue(rawSearchParams.search),
    status: firstValue(rawSearchParams.status) || "all",
    page: firstValue(rawSearchParams.page) || "1",
  });
  const filters = parsedFilters.success
    ? parsedFilters.data
    : { search: "", status: "all" as const, page: 1 };

  const createTestsQuery = () => {
    let query = supabase
      .from("tests")
      .select(
        "id, title, description, category, test_type, status, duration_minutes, start_at, end_at, passing_percentage, all_colleges, created_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false });

    if (filters.search) {
      query = query.ilike("title", `%${filters.search}%`);
    }
    if (filters.status === "draft" || filters.status === "completed") {
      query = query.eq("status", filters.status);
    } else if (filters.status === "inactive") {
      query = query.eq("status", "archived");
    } else if (filters.status === "published") {
      query = query.in("status", ["published", "active"]);
    } else if (filters.status === "scheduled") {
      query = query.eq("status", "scheduled");
    }
    return query;
  };

  const [firstResult, draftCount, publishedCount, scheduledCount] =
    await Promise.all([
      createTestsQuery().range(
        (filters.page - 1) * PAGE_SIZE,
        filters.page * PAGE_SIZE - 1,
      ),
      supabase
        .from("tests")
        .select("id", { count: "exact", head: true })
        .eq("status", "draft"),
      supabase
        .from("tests")
        .select("id", { count: "exact", head: true })
        .in("status", ["published", "active"]),
      supabase
        .from("tests")
        .select("id", { count: "exact", head: true })
        .eq("status", "scheduled"),
    ]);

  const totalCount = firstResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const testsResult =
    page === filters.page
      ? firstResult
      : await createTestsQuery().range(
          (page - 1) * PAGE_SIZE,
          page * PAGE_SIZE - 1,
        );

  let loadError: string | null = null;
  for (const error of [
    testsResult.error,
    draftCount.error,
    publishedCount.error,
    scheduledCount.error,
  ]) {
    if (error) {
      console.error("Test management query failed", { code: error.code });
      loadError =
        "Test data could not be loaded. Apply the Test Management migration and verify the Super Admin RLS policies.";
      break;
    }
  }

  const testRows = testsResult.data ?? [];
  const testIds = testRows.map((test) => test.id);
  const questionCounts = new Map<string, { count: number; marks: number }>();
  const collegeCounts = new Map<string, number>();

  if (testIds.length && !loadError) {
    const questionRows: Array<{ test_id: string; marks: number }> = [];
    const collegeRows: Array<{ test_id: string }> = [];
    let relationshipErrorCode: string | null = null;
    const relationPageSize = 1000;
    const maximumRelationRows = 100000;

    for (
      let offset = 0;
      offset <= maximumRelationRows;
      offset += relationPageSize
    ) {
      const { data, error } = await supabase
        .from("test_questions")
        .select("test_id, marks")
        .in("test_id", testIds)
        .order("test_id", { ascending: true })
        .order("question_order", { ascending: true })
        .range(offset, offset + relationPageSize - 1);
      if (error) {
        relationshipErrorCode = error.code;
        break;
      }
      const rows = data ?? [];
      questionRows.push(...rows);
      if (rows.length < relationPageSize) break;
      if (offset === maximumRelationRows) {
        relationshipErrorCode = "relation_limit";
      }
    }

    if (!relationshipErrorCode) {
      for (
        let offset = 0;
        offset <= maximumRelationRows;
        offset += relationPageSize
      ) {
        const { data, error } = await supabase
          .from("test_colleges")
          .select("test_id")
          .in("test_id", testIds)
          .order("test_id", { ascending: true })
          .order("college_id", { ascending: true })
          .range(offset, offset + relationPageSize - 1);
        if (error) {
          relationshipErrorCode = error.code;
          break;
        }
        const rows = data ?? [];
        collegeRows.push(...rows);
        if (rows.length < relationPageSize) break;
        if (offset === maximumRelationRows) {
          relationshipErrorCode = "relation_limit";
        }
      }
    }

    if (relationshipErrorCode) {
      console.error("Test relationship query failed", {
        code: relationshipErrorCode,
      });
      loadError =
        "Test questions or college assignments could not be loaded. Check the Test Management migration and RLS policies.";
    } else {
      for (const row of questionRows) {
        const current = questionCounts.get(row.test_id) ?? {
          count: 0,
          marks: 0,
        };
        current.count += 1;
        current.marks += Number(row.marks);
        questionCounts.set(row.test_id, current);
      }
      for (const row of collegeRows) {
        collegeCounts.set(
          row.test_id,
          (collegeCounts.get(row.test_id) ?? 0) + 1,
        );
      }
    }
  }

  const tests: TestListItem[] = testRows.map((test) => {
    const counts = questionCounts.get(test.id);
    return {
      ...test,
      passing_percentage: Number(test.passing_percentage),
      question_count: counts?.count ?? 0,
      total_marks: counts?.marks ?? 0,
      college_count: collegeCounts.get(test.id) ?? 0,
    };
  });

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Assessment delivery"
        title="Test management"
        description="Build assessments from the Question Bank, configure scoring and schedules, and control college eligibility."
        action={
          <Link
            href="/admin/tests/new"
            className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600"
          >
            <ClipboardCheck size={17} /> Create test
          </Link>
        }
      />

      {loadError ? (
        <DashboardError message={loadError} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Matching tests"
              value={totalCount}
              description="Tests in the current search and filter"
              icon={ClipboardCheck}
              tone="blue"
            />
            <StatCard
              label="Draft tests"
              value={draftCount.count ?? 0}
              description="Saved but not yet published"
              icon={FileQuestion}
              tone="navy"
            />
            <StatCard
              label="Published tests"
              value={publishedCount.count ?? 0}
              description="Open for eligible students"
              icon={CalendarClock}
              tone="green"
            />
            <StatCard
              label="Scheduled tests"
              value={scheduledCount.count ?? 0}
              description="Tests governed by a time window"
              icon={CalendarDays}
              tone="cyan"
            />
          </div>
          <TestManager
            tests={tests}
            totalCount={totalCount}
            page={page}
            totalPages={totalPages}
            search={filters.search ?? ""}
            status={filters.status}
          />
        </>
      )}
    </DashboardShell>
  );
}
