import { z } from "zod";

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export type FormActionState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
  accessCode?: string;
};

export type MutationResult = {
  success: boolean;
  message: string;
};

export const collegeInputSchema = z.object({
  id: z.preprocess(blankToUndefined, z.uuid().optional()),
  name: z.string().trim().min(2, "Enter a college name").max(180),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Enter a college code")
    .max(30)
    .regex(/^[A-Z0-9][A-Z0-9_-]*$/, "Use letters, numbers, hyphens or underscores"),
  address: z.preprocess(blankToUndefined, z.string().trim().max(500).optional()),
  contactEmail: z.preprocess(
    blankToUndefined,
    z.email("Enter a valid contact email").optional(),
  ),
  contactPhone: z.preprocess(
    blankToUndefined,
    z
      .string()
      .trim()
      .min(7, "Enter a valid contact number")
      .max(25)
      .regex(/^[+()\d\s.-]+$/, "Enter a valid contact number")
      .optional(),
  ),
});

export const collegeIdSchema = z.uuid("Invalid college ID");

export const accessCodeInputSchema = z.object({
  collegeId: z.uuid("Select a college"),
  expiresAt: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) =>
        !value ||
        (!Number.isNaN(Date.parse(value)) && Date.parse(value) > Date.now()),
      "Expiry must be a valid future date and time",
    )
    .transform((value) => (value ? new Date(value).toISOString() : null)),
  maxUses: z.preprocess(
    blankToUndefined,
    z.coerce.number().int().min(1).max(100000).optional(),
  ),
});

export const accessCodeIdSchema = z.uuid("Invalid access code ID");
