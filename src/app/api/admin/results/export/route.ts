import { requireProfile } from "@/lib/auth/require-profile";
import {
  adminResultListRowSchema,
  resultsFiltersSchema,
} from "@/lib/validations/results";
import {
  createResultsWorkbook,
  type ResultsExportRow,
} from "@/lib/results/excel";
import {
  auditStudentDataExport,
  exportErrorResponse,
  privateExportHeaders,
} from "@/lib/audit/exports";

export const runtime = "nodejs";

const EXPORT_PAGE_SIZE = 500;
const MAX_EXPORT_ROWS = 10_000;

export async function GET(request: Request) {
  const { supabase } = await requireProfile("super_admin");
  const searchParams = new URL(request.url).searchParams;
  const parsedFilters = resultsFiltersSchema.safeParse({
    search: searchParams.get("search") ?? "",
    collegeId: searchParams.get("collegeId") ?? undefined,
    testId: searchParams.get("testId") ?? undefined,
    dateFrom: searchParams.get("dateFrom") ?? undefined,
    dateTo: searchParams.get("dateTo") ?? undefined,
    status: searchParams.get("status") ?? "all",
    page: "1",
  });

  if (!parsedFilters.success) {
    return exportErrorResponse("The result export filters are invalid.", 400);
  }

  const filters = parsedFilters.data;
  const exportRows: ResultsExportRow[] = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.rpc("admin_search_results", {
      p_search: filters.search || null,
      p_college_id: filters.collegeId ?? null,
      p_test_id: filters.testId ?? null,
      p_date_from: filters.dateFrom ?? null,
      p_date_to: filters.dateTo ?? null,
      p_status: filters.status,
      p_page: page,
      p_page_size: EXPORT_PAGE_SIZE,
    });

    if (error) {
      console.error("Results export query failed", { code: error.code });
      return exportErrorResponse("Results could not be exported. Please retry.");
    }

    const parsedRows = adminResultListRowSchema
      .array()
      .safeParse(data ?? []);
    if (!parsedRows.success) {
      console.error("Results export query returned an invalid data shape");
      return exportErrorResponse("The result export data was invalid.");
    }

    const rows = parsedRows.data;
    if (exportRows.length + rows.length > MAX_EXPORT_ROWS) {
      return exportErrorResponse(
        `This export exceeds the ${MAX_EXPORT_ROWS.toLocaleString()}-result limit. Narrow the filters and try again.`,
        413,
      );
    }
    exportRows.push(
      ...rows.map((row) => ({
        student_name: row.student_name,
        student_email: row.student_email,
        college_name: row.college_name,
        test_name: row.test_name,
        submitted_at: row.submitted_at,
        total_questions: row.total_questions,
        correct_answers: row.correct_answers,
        incorrect_answers: row.incorrect_answers,
        unanswered_questions: row.unanswered_questions,
        max_marks: row.max_marks,
        positive_marks: row.positive_marks,
        negative_marks: row.negative_marks,
        total_marks: row.total_marks,
        percentage: row.percentage,
        status: row.is_published
          ? "Published"
          : row.approval_status === "approved"
            ? "Approved"
            : row.approval_status === "rejected"
              ? "Rejected"
              : "Pending approval",
        published_at: row.published_at,
      })),
    );

    if (rows.length < EXPORT_PAGE_SIZE) break;
  }

  try {
    const workbook = await createResultsWorkbook(exportRows);
    const audited = await auditStudentDataExport({
      supabase,
      exportType: "results",
      filters: {
        search_applied: Boolean(filters.search),
        college_id: filters.collegeId ?? null,
        test_id: filters.testId ?? null,
        date_from: filters.dateFrom ?? null,
        date_to: filters.dateTo ?? null,
        status: filters.status,
      },
      recordCount: exportRows.length,
    });
    if (!audited) {
      return exportErrorResponse(
        "The export could not be completed because its audit record could not be saved.",
      );
    }

    return new Response(new Uint8Array(workbook), {
      headers: privateExportHeaders(
        'attachment; filename="synkode-results.xlsx"',
      ),
    });
  } catch {
    console.error("Excel results export could not be generated");
    return exportErrorResponse(
      "The Excel results export could not be generated. Please retry.",
    );
  }
}
