import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("Enter a valid Gmail address").regex(/@gmail\.com$/i, "Use a Gmail address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const accessCodeSchema = z.object({
  accessCode: z.string().trim().min(6, "Enter a valid access code").max(30),
});

export const studentRegistrationSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  contactNumber: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  email: z.email("Enter a valid Gmail address").regex(/@gmail\.com$/i, "Use a Gmail address"),
  qualification: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
  semester: z.string().trim().min(1).max(30),
  cgpa: z
    .string()
    .trim()
    .regex(/^(?:\d|10)(?:\.\d{1,2})?$/, "Enter a CGPA from 0 to 10")
    .transform(Number)
    .pipe(z.number().min(0).max(10)),
  address: z.string().trim().min(10).max(500),
  gender: z.enum(["Male", "Female", "Non-binary", "Prefer not to say"]),
  password: z.string().min(8).regex(/[A-Z]/, "Include an uppercase letter").regex(/[0-9]/, "Include a number"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match",
});

export type RegistrationActionState = {
  status: "idle" | "error" | "success";
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Partial<Record<
    "fullName" | "contactNumber" | "email" | "qualification" | "department" | "semester" | "cgpa" | "address" | "gender",
    string
  >>;
};
