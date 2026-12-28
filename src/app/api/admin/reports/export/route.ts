import ExcelJS from "exceljs";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  auditStudentDataExport,
  exportErrorResponse,
  privateExportHeaders,
} from "@/lib/audit/exports";
import {
  parseReportFilters,
  reportsAnalyticsSchema,
  type ReportFilters,
} from "@/lib/validations/reports";

export const runtime = "nodejs";

const MAX_EXPORT_ROWS = 10_000;

function formatWorksheet(worksheet: ExcelJS.Worksheet) {
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  const header = worksheet.getRow(1);
  header.height = 26;
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0A1F44" },
  };
  header.alignment = { vertical: "middle", wrapText: true };
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) row.alignment = { vertical: "top", wrapText: true };
  });
  if (worksheet.columnCount) {
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: worksheet.columnCount },
    };
  }
}

export async function GET(request: Request) {
  const { supabase } = await requireProfile("super_admin");
  let filters: ReportFilters;
  try {
    filters = parseReportFilters(new URL(request.url).searchParams);
  } catch {
    return exportErrorResponse("The report export filters are invalid.", 400);
  }

  const { data, error } = await supabase.rpc("admin_reports_analytics", {
    p_date_from: filters.dateFrom ?? null,
    p_date_to: filters.dateTo ?? null,
    p_college_id: filters.collegeId ?? null,
    p_test_id: filters.testId ?? null,
    p_department: filters.department ?? null,
    p_status: filters.status,
  });
  if (error) {
    console.error("Reports export query failed", { code: error.code });
    return exportErrorResponse("Reports could not be exported. Please retry.");
  }

  const parsedReport = reportsAnalyticsSchema.safeParse(data);
  if (!parsedReport.success) {
    console.error("Reports export RPC returned an invalid response shape");
    return exportErrorResponse("The report export data was invalid.");
  }

  try {
    const report = parsedReport.data;
    const exportedRecordCount =
      report.monthly_registrations.length +
      report.department_distribution.length +
      report.qualification_distribution.length +
      report.college_performance.length +
      report.test_performance.length +
      report.question_performance.length +
      report.category_performance.length +
      report.difficulty_performance.length;
    if (exportedRecordCount > MAX_EXPORT_ROWS) {
      return exportErrorResponse(
        `This report exceeds the ${MAX_EXPORT_ROWS.toLocaleString()}-row limit. Narrow the filters and try again.`,
        413,
      );
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SynSphere-SynKode Assessment Portal";
    workbook.created = new Date();

    const overview = workbook.addWorksheet("Overview");
    overview.columns = [
      { header: "Metric", key: "metric", width: 34 },
      { header: "Value", key: "value", width: 20 },
    ];
    overview.addRows([
      { metric: "Registered students", value: report.overview.total_students },
      { metric: "Active students", value: report.overview.active_students },
      { metric: "Inactive students", value: report.overview.inactive_students },
      { metric: "Colleges", value: report.overview.total_colleges },
      { metric: "Tests created", value: report.overview.total_tests },
      { metric: "Published tests", value: report.overview.published_tests },
      { metric: "Scheduled tests", value: report.overview.scheduled_tests },
      { metric: "Completed tests", value: report.overview.completed_tests },
      { metric: "Test attempts", value: report.overview.total_attempts },
      { metric: "Completed examinations", value: report.overview.completed_examinations },
      { metric: "Pending result approvals", value: report.overview.pending_approvals },
      { metric: "Published results", value: report.overview.published_results },
      { metric: "Average score (%)", value: report.overview.average_score },
      { metric: "Overall pass percentage", value: report.overview.overall_pass_percentage },
    ]);
    formatWorksheet(overview);

    const registrations = workbook.addWorksheet("Registrations");
    registrations.columns = [
      { header: "Month", key: "month", width: 18 },
      { header: "Registrations", key: "registrations", width: 18 },
    ];
    registrations.addRows(report.monthly_registrations);
    formatWorksheet(registrations);

    const collegePerformance = workbook.addWorksheet("College Performance");
    collegePerformance.columns = [
      { header: "College", key: "college_name", width: 32 },
      { header: "Registered Students", key: "registered_students", width: 22 },
      { header: "Test Participation", key: "test_participation", width: 20 },
      { header: "Average Score (%)", key: "average_score", width: 18 },
      { header: "Pass Percentage", key: "pass_percentage", width: 18 },
      { header: "Highest Score (%)", key: "highest_score", width: 18 },
    ];
    collegePerformance.addRows(report.college_performance);
    formatWorksheet(collegePerformance);

    const testPerformance = workbook.addWorksheet("Test Performance");
    testPerformance.columns = [
      { header: "Test", key: "test_name", width: 36 },
      { header: "Status", key: "status", width: 16 },
      { header: "Participants", key: "participation", width: 16 },
      { header: "Eligible Students", key: "eligible_students", width: 20 },
      { header: "Participation Rate (%)", key: "participation_rate", width: 22 },
      { header: "Average Score (%)", key: "average_score", width: 18 },
      { header: "Highest Score (%)", key: "highest_score", width: 18 },
      { header: "Lowest Score (%)", key: "lowest_score", width: 18 },
      { header: "Pass Percentage", key: "pass_percentage", width: 18 },
      { header: "Fail Percentage", key: "fail_percentage", width: 18 },
    ];
    testPerformance.addRows(report.test_performance);
    formatWorksheet(testPerformance);

    const questions = workbook.addWorksheet("Question Performance");
    questions.columns = [
      { header: "Question", key: "question_text", width: 60 },
      { header: "Category", key: "category", width: 28 },
      { header: "Difficulty", key: "difficulty", width: 16 },
      { header: "Answered", key: "answered", width: 14 },
      { header: "Correct (%)", key: "correct_percentage", width: 16 },
      { header: "Incorrect (%)", key: "incorrect_percentage", width: 16 },
      { header: "Unanswered (%)", key: "unanswered_percentage", width: 18 },
    ];
    questions.addRows(report.question_performance);
    formatWorksheet(questions);

    for (const [sheetName, rows] of [
      ["Department Distribution", report.department_distribution],
      ["Qualification Distribution", report.qualification_distribution],
      ["Category Performance", report.category_performance],
      ["Difficulty Performance", report.difficulty_performance],
    ] as const) {
      const worksheet = workbook.addWorksheet(sheetName);
      worksheet.columns = Object.keys(rows[0] ?? { name: "", count: 0 }).map(
        (key) => ({ header: key.replaceAll("_", " "), key, width: 24 }),
      );
      worksheet.addRows(rows);
      formatWorksheet(worksheet);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const audited = await auditStudentDataExport({
      supabase,
      exportType: "reports",
      filters: {
        date_from: filters.dateFrom ?? null,
        date_to: filters.dateTo ?? null,
        college_id: filters.collegeId ?? null,
        test_id: filters.testId ?? null,
        department_applied: Boolean(filters.department),
        status: filters.status,
      },
      recordCount: exportedRecordCount,
    });
    if (!audited) {
      return exportErrorResponse(
        "The export could not be completed because its audit record could not be saved.",
      );
    }

    return new Response(new Uint8Array(buffer), {
      headers: privateExportHeaders(
        'attachment; filename="synkode-reports-analytics.xlsx"',
      ),
    });
  } catch {
    console.error("Excel report export could not be generated");
    return exportErrorResponse(
      "The Excel report could not be generated. Please retry.",
    );
  }
}
