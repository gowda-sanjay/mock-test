import { z } from "zod";

const nullableText = (maxLength: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? null : value,
    z.string().trim().max(maxLength).nullable(),
  );

export const studentFiltersSchema = z.object({
  search: z.string().trim().max(120).catch(""),
  collegeId: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.uuid().optional(),
  ),
  status: z.enum(["all", "active", "inactive"]).catch("all"),
  page: z.coerce.number().int().min(1).max(1_000_000).catch(1),
});

export const studentProfileUpdateSchema = z.object({
  id: z.uuid(),
  full_name: z.string().trim().min(2).max(120),
  contact_number: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? null : value,
    z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number.")
      .nullable(),
  ),
  college_id: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? null : value,
    z.uuid().nullable(),
  ),
  qualification: nullableText(100),
  department: nullableText(100),
  semester: nullableText(30),
  cgpa: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? null : value,
    z.coerce.number().finite().min(0).max(10).multipleOf(0.01).nullable(),
  ),
  address: nullableText(500),
  gender: nullableText(40),
});

export type StudentProfileUpdate = z.infer<typeof studentProfileUpdateSchema>;
