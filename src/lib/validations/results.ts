import { z } from "zod";

const optionalUuid = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.uuid().optional(),
);

export const resultsFiltersSchema = z
  .object({
    search: z.string().trim().max(120).catch(""),
    collegeId: optionalUuid,
    testId: optionalUuid,
    dateFrom: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.iso.date().optional(),
    ),
    dateTo: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.iso.date().optional(),
    ),
    status: z
      .enum(["all", "pending", "approved", "rejected", "published"])
      .catch("all"),
    page: z.coerce.number().int().min(1).catch(1),
  })
  .superRefine((filters, context) => {
    if (
      filters.dateFrom &&
      filters.dateTo &&
      filters.dateFrom > filters.dateTo
    ) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "The end date must be on or after the start date.",
      });
    }
  });

export const resultIdSchema = z.uuid("Invalid result ID.");

export const resultReviewSchema = z.object({
  resultId: resultIdSchema,
  decision: z.enum(["approved", "rejected"]),
  administrativeNotes: z.string().trim().max(2000),
});

export const resultPublicationSchema = z.object({
  resultId: resultIdSchema,
});

const numericValue = z
  .union([z.number(), z.string()])
  .transform((value) => Number(value))
  .refine(Number.isFinite);

const nullableNumericValue = z.union([numericValue, z.null()]);

export const adminResultListRowSchema = z.object({
  result_id: resultIdSchema,
  student_id: z.uuid(),
  student_name: z.string(),
  student_email: z.email(),
  college_id: z.uuid().nullable(),
  college_name: z.string(),
  test_id: z.uuid(),
  test_name: z.string(),
  submitted_at: z.iso.datetime({ offset: true }),
  total_questions: z.number().int().nonnegative(),
  correct_answers: z.number().int().nonnegative(),
  incorrect_answers: z.number().int().nonnegative(),
  unanswered_questions: z.number().int().nonnegative(),
  max_marks: nullableNumericValue,
  positive_marks: nullableNumericValue,
  negative_marks: nullableNumericValue,
  total_marks: numericValue,
  percentage: numericValue,
  approval_status: z.enum(["pending", "approved", "rejected"]),
  is_published: z.boolean(),
  published_at: z.iso.datetime({ offset: true }).nullable(),
  total_count: numericValue,
});

export const adminResultsSummaryRowSchema = z.object({
  total_submissions: numericValue,
  pending_approval: numericValue,
  approved_results: numericValue,
  published_results: numericValue,
  average_score: numericValue,
  highest_score: numericValue,
});

export const adminCollegePerformanceRowSchema = z.object({
  college_id: z.uuid().nullable(),
  college_name: z.string(),
  submissions: numericValue,
  average_score: numericValue.nullable(),
  highest_score: numericValue.nullable(),
});

export type ResultsFilters = z.infer<typeof resultsFiltersSchema>;
