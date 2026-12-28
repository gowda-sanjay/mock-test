import { z } from "zod";

export const questionCategories = [
  "Quantitative Aptitude",
  "Logical Reasoning",
  "Verbal Ability",
  "Numerical Ability",
  "Technical Knowledge",
  "General Knowledge",
  "Data Interpretation",
] as const;

export const questionDifficulties = ["easy", "medium", "hard"] as const;

export const questionOptionSchema = z.object({
  option_text: z.string().trim().min(1, "Enter option text").max(2000),
  is_correct: z.boolean(),
  option_order: z.number().int().min(1),
});

const questionObjectSchema = z.object({
  id: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.uuid().optional(),
  ),
  question_text: z.string().trim().min(5, "Enter the question").max(5000),
  category: z.enum(questionCategories),
  difficulty: z.enum(questionDifficulties),
  marks: z.number().finite().min(0.01).max(99999.99),
  negative_marks: z.number().finite().min(0).max(99999.99),
  explanation: z
    .preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? null : value,
      z.string().trim().max(5000).nullable(),
    )
    .optional(),
  is_active: z.boolean().default(true),
  options: z.array(questionOptionSchema).min(4),
});

function validateQuestionOptions(
  question: { options: Array<z.infer<typeof questionOptionSchema>> },
  context: z.RefinementCtx,
) {
  if (question.options.filter((option) => option.is_correct).length !== 1) {
    context.addIssue({
      code: "custom",
      path: ["options"],
      message: "Choose exactly one correct answer.",
    });
  }

  const orders = question.options.map((option) => option.option_order);
  if (new Set(orders).size !== orders.length) {
    context.addIssue({
      code: "custom",
      path: ["options"],
      message: "Each option must have a unique order.",
    });
  }
  if (orders.some((order, index) => order !== index + 1)) {
    context.addIssue({
      code: "custom",
      path: ["options"],
      message: "Options must be ordered consecutively starting at 1.",
    });
  }
}

export const questionSchema = questionObjectSchema.superRefine(
  validateQuestionOptions,
);
export const importQuestionSchema = questionObjectSchema
  .omit({ id: true })
  .superRefine(validateQuestionOptions);
export const importQuestionsSchema = z.array(importQuestionSchema).min(1).max(500);

export const questionIdSchema = z.uuid("Invalid question ID");
export const questionFiltersSchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.enum(questionCategories).optional(),
  difficulty: z.enum(questionDifficulties).optional(),
  page: z.coerce.number().int().min(1).catch(1),
});

export type QuestionInput = z.infer<typeof questionSchema>;
export type ImportedQuestion = z.infer<typeof importQuestionSchema>;
