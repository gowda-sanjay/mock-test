import { z } from "zod";

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalContactEmail = z.preprocess(
  blankToUndefined,
  z.email("Enter a valid contact email").max(254).optional(),
);

const optionalContactNumber = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .min(7, "Enter a valid contact number")
    .max(25)
    .regex(/^[+()\d\s.-]+$/, "Enter a valid contact number")
    .optional(),
);

const optionalWebsite = z.preprocess(
  blankToUndefined,
  z
    .url("Enter a valid website URL")
    .max(2048)
    .refine((value) => /^https?:\/\//i.test(value), {
      message: "Use an HTTP or HTTPS website URL.",
    })
    .optional(),
);

const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Enter a 6-digit hex color such as #0A1F44.");

export const platformSettingsSchema = z.object({
  instituteName: z.string().trim().min(2).max(180),
  platformName: z.string().trim().min(2).max(180),
  contactEmail: optionalContactEmail,
  contactNumber: optionalContactNumber,
  websiteUrl: optionalWebsite,
  tagline: z.string().trim().min(2).max(160),
  brandNavy: colorSchema,
  brandBlue: colorSchema,
  brandCyan: colorSchema,
  backgroundColor: colorSchema,
});

export const platformSettingsRowSchema = z.object({
  id: z.literal(1),
  institute_name: z.string(),
  platform_name: z.string(),
  logo_path: z.string().nullable(),
  contact_email: z.email().nullable(),
  contact_number: z.string().nullable(),
  website_url: z.url().nullable(),
  tagline: z.string(),
  brand_navy: colorSchema,
  brand_blue: colorSchema,
  brand_cyan: colorSchema,
  background_color: colorSchema,
  updated_by: z.uuid().nullable(),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
});

export const publicPlatformBrandingSchema = z.object({
  institute_name: z.string().min(2).max(180),
  platform_name: z.string().min(2).max(180),
  logo_path: z.string().nullable(),
  tagline: z.string().min(2).max(160),
  brand_navy: colorSchema,
  brand_blue: colorSchema,
  brand_cyan: colorSchema,
  background_color: colorSchema,
});

export const adminProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(120),
  contactNumber: optionalContactNumber,
});

export const adminPasswordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(12, "Use at least 12 characters.")
      .max(128, "Password is too long."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "The passwords do not match.",
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password different from your current password.",
  });
