"use client";

import Link from "next/link";
import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { updateStudentAction, type StudentUpdateState } from "./actions";

export type StudentProfileRecord = {
  id: string;
  full_name: string;
  contact_number: string | null;
  email: string;
  college_id: string | null;
  qualification: string | null;
  department: string | null;
  semester: string | null;
  cgpa: number | null;
  address: string | null;
  gender: string | null;
  is_active: boolean;
  created_at: string;
};

export type StudentCollegeOption = {
  id: string;
  name: string;
  is_active: boolean;
};

const initialState: StudentUpdateState = {
  status: "idle",
  message: "",
};

const genders = ["Female", "Male", "Non-binary", "Prefer not to say"];

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function fieldClassName() {
  return "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal outline-none transition focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";
}

export function StudentForm({
  student,
  colleges,
}: {
  student: StudentProfileRecord;
  colleges: StudentCollegeOption[];
}) {
  const [state, formAction, pending] = useActionState(
    updateStudentAction,
    initialState,
  );
  const fieldError = (field: string) => state.fieldErrors?.[field]?.[0];

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="id" value={student.id} />
      {state.message && (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            state.status === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {state.message}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-[#0A1F44]">Student information</h2>
            <p className="mt-1 text-sm text-slate-500">
              Update profile details. Email and role are read-only to protect the Auth identity and account permissions.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              student.is_active
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {student.is_active ? "Active account" : "Inactive account"}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            Full name
            <input
              name="full_name"
              required
              minLength={2}
              maxLength={120}
              defaultValue={student.full_name}
              disabled={pending}
              className={fieldClassName()}
            />
            {fieldError("full_name") && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {fieldError("full_name")}
              </span>
            )}
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Contact number
            <input
              name="contact_number"
              type="tel"
              maxLength={10}
              defaultValue={student.contact_number ?? ""}
              disabled={pending}
              placeholder="10-digit mobile number"
              className={fieldClassName()}
            />
            {fieldError("contact_number") && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {fieldError("contact_number")}
              </span>
            )}
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Email
            <input
              type="email"
              value={student.email}
              readOnly
              aria-describedby="student-email-note"
              className={`${fieldClassName()} text-slate-500`}
            />
            <span
              id="student-email-note"
              className="mt-1 block text-xs font-normal text-slate-400"
            >
              Read-only; changing email must go through Supabase Auth verification.
            </span>
          </label>

          <label className="text-sm font-semibold text-slate-700">
            College
            <select
              name="college_id"
              defaultValue={student.college_id ?? ""}
              disabled={pending}
              className={fieldClassName()}
            >
              <option value="">Not assigned</option>
              {colleges.map((college) => (
                <option key={college.id} value={college.id}>
                  {college.name}
                  {!college.is_active ? " (inactive)" : ""}
                </option>
              ))}
            </select>
            {fieldError("college_id") && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {fieldError("college_id")}
              </span>
            )}
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Qualification
            <input
              name="qualification"
              maxLength={100}
              defaultValue={student.qualification ?? ""}
              disabled={pending}
              className={fieldClassName()}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Department
            <input
              name="department"
              maxLength={100}
              defaultValue={student.department ?? ""}
              disabled={pending}
              className={fieldClassName()}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Semester / year
            <input
              name="semester"
              maxLength={30}
              defaultValue={student.semester ?? ""}
              disabled={pending}
              className={fieldClassName()}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700">
            CGPA (0–10)
            <input
              name="cgpa"
              type="number"
              min={0}
              max={10}
              step={0.01}
              defaultValue={student.cgpa ?? ""}
              disabled={pending}
              className={fieldClassName()}
            />
            {fieldError("cgpa") && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {fieldError("cgpa")}
              </span>
            )}
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Gender
            <select
              name="gender"
              defaultValue={student.gender ?? ""}
              disabled={pending}
              className={fieldClassName()}
            >
              <option value="">Not specified</option>
              {student.gender && !genders.includes(student.gender) && (
                <option value={student.gender}>{student.gender}</option>
              )}
              {genders.map((gender) => (
                <option key={gender} value={gender}>
                  {gender}
                </option>
              ))}
            </select>
            {fieldError("gender") && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {fieldError("gender")}
              </span>
            )}
          </label>

          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Address
            <textarea
              name="address"
              rows={3}
              maxLength={500}
              defaultValue={student.address ?? ""}
              disabled={pending}
              className={`${fieldClassName()} resize-y`}
            />
          </label>

          <div className="text-sm font-semibold text-slate-700">
            Account role
            <p className={`${fieldClassName()} bg-slate-50 text-slate-500`}>
              Student · role changes are not available here
            </p>
          </div>

          <div className="text-sm font-semibold text-slate-700">
            Registration date
            <p className={`${fieldClassName()} bg-slate-50 text-slate-500`}>
              {dateLabel(student.created_at)}
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap justify-end gap-3">
        <Link
          href="/admin/students"
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
        >
          Back to students
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && <LoaderCircle size={16} className="animate-spin" />}
          {pending ? "Saving..." : "Save student"}
        </button>
      </div>
    </form>
  );
}
