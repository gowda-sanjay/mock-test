import { z } from "zod";

const optionalUuid = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.uuid().optional(),
);

const optionalDate = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.iso.date().optional(),
);

export const reportFiltersSchema = z
  .object({
    dateFrom: optionalDate,
    dateTo: optionalDate,
    collegeId: optionalUuid,
    testId: optionalUuid,
    department: z.string().trim().max(120).optional().catch(undefined),
    status: z
      .enum(["all", "pending", "approved", "rejected", "published"])
      .catch("all"),
  })
  .superRefine((filters, context) => {
    if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "The end date must be on or after the start date.",
      });
    }
  });

const numeric = z.coerce.number().finite();
const nullableNumeric = numeric.nullable();

export const reportsAnalyticsSchema = z.object({
  overview: z.object({
    total_students: numeric,
    active_students: numeric,
    inactive_students: numeric,
    total_colleges: numeric,
    total_tests: numeric,
    published_tests: numeric,
    scheduled_tests: numeric,
    completed_tests: numeric,
    total_attempts: numeric,
    completed_examinations: numeric,
    pending_approvals: numeric,
    published_results: numeric,
    average_score: numeric,
    overall_pass_percentage: numeric,
  }),
  monthly_registrations: z.array(
    z.object({ month: z.string(), registrations: numeric }),
  ),
  department_distribution: z.array(z.object({ name: z.string(), count: numeric })),
  qualification_distribution: z.array(
    z.object({ name: z.string(), count: numeric }),
  ),
  college_performance: z.array(
    z.object({
      college_id: z.uuid(),
      college_name: z.string(),
      registered_students: numeric,
      test_participation: numeric,
      average_score: nullableNumeric,
      pass_percentage: numeric,
      highest_score: nullableNumeric,
    }),
  ),
  test_performance: z.array(
    z.object({
      test_id: z.uuid(),
      test_name: z.string(),
      status: z.string(),
      participation: numeric,
      eligible_students: numeric,
      participation_rate: numeric,
      average_score: nullableNumeric,
      highest_score: nullableNumeric,
      lowest_score: nullableNumeric,
      pass_percentage: numeric,
      fail_percentage: numeric,
    }),
  ),
  question_performance: z.array(
    z.object({
      question_id: z.uuid(),
      question_text: z.string(),
      category: z.string(),
      difficulty: z.string(),
      answered: numeric,
      correct: numeric,
      incorrect: numeric,
      unanswered: numeric,
      correct_percentage: nullableNumeric,
      incorrect_percentage: nullableNumeric,
      unanswered_percentage: nullableNumeric,
    }),
  ),
  category_performance: z.array(
    z.object({
      name: z.string(),
      questions: numeric,
      correct: numeric,
      incorrect: numeric,
      unanswered: numeric,
      accuracy: nullableNumeric,
    }),
  ),
  difficulty_performance: z.array(
    z.object({
      name: z.string(),
      questions: numeric,
      accuracy: nullableNumeric,
    }),
  ),
});

export type ReportFilters = z.infer<typeof reportFiltersSchema>;
export type ReportsAnalytics = z.infer<typeof reportsAnalyticsSchema>;

export function parseReportFilters(params: URLSearchParams): ReportFilters {
  const parsed = reportFiltersSchema.safeParse({
    dateFrom: params.get("dateFrom") ?? undefined,
    dateTo: params.get("dateTo") ?? undefined,
    collegeId: params.get("collegeId") ?? undefined,
    testId: params.get("testId") ?? undefined,
    department: params.get("department") ?? undefined,
    status: params.get("status") ?? "all",
  });

  if (!parsed.success) {
    throw new Error("Report filters are invalid.");
  }
  return parsed.data;
}

export function reportQuery(filters: ReportFilters) {
  const params = new URLSearchParams();
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.collegeId) params.set("collegeId", filters.collegeId);
  if (filters.testId) params.set("testId", filters.testId);
  if (filters.department) params.set("department", filters.department);
  if (filters.status !== "all") params.set("status", filters.status);
  return params;
}
