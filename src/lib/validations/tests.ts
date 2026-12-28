import { z } from "zod";
import { questionCategories } from "./questions";

export const testTypes = ["instant", "scheduled"] as const;
export const testStatuses = ["draft", "published", "completed", "inactive"] as const;

const optionalDateTimeSchema = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? null : value,
  z.iso.datetime({ offset: true }).nullable(),
);

export const testQuestionSelectionSchema = z.object({
  question_id: z.uuid("Select a valid question."),
  question_order: z.number().int().min(1),
  marks: z.number().finite().min(0.01).max(99999.99).multipleOf(0.01),
});

export const testManagementSchema = z
  .object({
    id: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z.uuid().optional(),
    ),
    title: z.string().trim().min(3, "Enter a test title.").max(200),
    description: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? null : value,
      z.string().trim().max(5000).nullable(),
    ),
    category: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? null : value,
      z.string().trim().max(120).nullable(),
    ),
    test_type: z.enum(testTypes),
    duration_minutes: z.number().int().min(1).max(10080),
    passing_percentage: z.number().finite().min(0).max(100).multipleOf(0.01),
    negative_marking: z.boolean(),
    random_question_order: z.boolean(),
    random_option_order: z.boolean(),
    start_at: optionalDateTimeSchema,
    end_at: optionalDateTimeSchema,
    status: z.enum(testStatuses),
    max_attempts: z.number().int().min(1).max(10),
    instructions: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? null : value,
      z.string().trim().max(5000).nullable(),
    ),
    all_colleges: z.boolean(),
    college_ids: z.array(z.uuid()).max(1000),
    questions: z.array(testQuestionSelectionSchema).max(500),
  })
  .superRefine((test, context) => {
    const questionIds = test.questions.map((question) => question.question_id);
    if (new Set(questionIds).size !== questionIds.length) {
      context.addIssue({
        code: "custom",
        path: ["questions"],
        message: "A question can only be added once to a test.",
      });
    }

    if (
      test.questions.some(
        (question, index) => question.question_order !== index + 1,
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["questions"],
        message: "Questions must be ordered consecutively.",
      });
    }

    if (test.all_colleges && test.college_ids.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["college_ids"],
        message: "Remove selected colleges when assigning this test to all colleges.",
      });
    }
    if (!test.all_colleges && test.college_ids.length === 0) {
      context.addIssue({
        code: "custom",
        path: ["college_ids"],
        message: "Select at least one college or choose all colleges.",
      });
    }
    if (new Set(test.college_ids).size !== test.college_ids.length) {
      context.addIssue({
        code: "custom",
        path: ["college_ids"],
        message: "A college can only be assigned once.",
      });
    }

    if (
      test.start_at &&
      test.end_at &&
      Date.parse(test.end_at) <= Date.parse(test.start_at)
    ) {
      context.addIssue({
        code: "custom",
        path: ["end_at"],
        message: "The end date and time must be after the start.",
      });
    }

    if (
      test.status === "published" &&
      test.test_type === "scheduled" &&
      (!test.start_at || !test.end_at)
    ) {
      context.addIssue({
        code: "custom",
        path: ["start_at"],
        message: "A published scheduled test needs both start and end times.",
      });
    }

    if (test.status !== "draft" && test.questions.length === 0) {
      context.addIssue({
        code: "custom",
        path: ["questions"],
        message: "Add at least one question before publishing a test.",
      });
    }
  });

export const testIdSchema = z.uuid("Invalid test ID.");

export const testFiltersSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", ...testStatuses, "scheduled"]).catch("all"),
  page: z.coerce.number().int().min(1).catch(1),
});

export const questionSearchSchema = z.object({
  search: z.string().trim().max(120).catch(""),
  category: z.enum(["", ...questionCategories]).catch(""),
  difficulty: z.enum(["easy", "medium", "hard", ""]).catch(""),
  marksMin: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.coerce.number().finite().min(0.01).max(99999.99).optional(),
  ),
  marksMax: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.coerce.number().finite().min(0.01).max(99999.99).optional(),
  ),
  page: z.coerce.number().int().min(1).max(1_000_000).catch(1),
}).superRefine((filters, context) => {
  if (
    filters.marksMin !== undefined &&
    filters.marksMax !== undefined &&
    filters.marksMin > filters.marksMax
  ) {
    context.addIssue({
      code: "custom",
      path: ["marksMax"],
      message: "Maximum marks must be at least the minimum marks.",
    });
  }
});

export type TestManagementInput = z.infer<typeof testManagementSchema>;
export type TestQuestionSelection = z.infer<
  typeof testQuestionSelectionSchema
>;
