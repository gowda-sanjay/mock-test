"use client";

import { useActionState } from "react";
import {
  updateStudentProfileAction,
  type StudentProfileActionState,
} from "./actions";

const initialState: StudentProfileActionState = {
  status: "idle",
  message: "",
};

const labelClass = "text-sm font-medium text-slate-700";
const inputClass =
  "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function ActionMessage({ state }: { state: StudentProfileActionState }) {
  if (!state.message) return null;
  return (
    <div
      role={state.status === "error" ? "alert" : "status"}
      className={`rounded-lg border px-4 py-3 text-sm ${
        state.status === "error"
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {state.message}
    </div>
  );
}

function FieldError({ value }: { value?: string[] }) {
  return value?.[0] ? (
    <span className="mt-1 block text-xs text-red-600">{value[0]}</span>
  ) : null;
}

export function StudentProfileForm({
  fullName,
  contactNumber,
  qualification,
  department,
  semester,
  cgpa,
  address,
  gender,
}: {
  fullName: string;
  contactNumber: string | null;
  qualification: string | null;
  department: string | null;
  semester: string | null;
  cgpa: number | null;
  address: string | null;
  gender: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateStudentProfileAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-5">
      <ActionMessage state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={`${labelClass} block`}>
          Full name
          <input
            name="full_name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={fullName}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.full_name} />
        </label>
        <label className={`${labelClass} block`}>
          Contact number
          <input
            name="contact_number"
            type="tel"
            maxLength={10}
            defaultValue={contactNumber ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.contact_number} />
        </label>
        <label className={`${labelClass} block`}>
          Qualification
          <input
            name="qualification"
            maxLength={100}
            defaultValue={qualification ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.qualification} />
        </label>
        <label className={`${labelClass} block`}>
          Department
          <input
            name="department"
            maxLength={100}
            defaultValue={department ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.department} />
        </label>
        <label className={`${labelClass} block`}>
          Semester / year
          <input
            name="semester"
            maxLength={30}
            defaultValue={semester ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.semester} />
        </label>
        <label className={`${labelClass} block`}>
          CGPA
          <input
            name="cgpa"
            type="number"
            min="0"
            max="10"
            step="0.01"
            defaultValue={cgpa ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.cgpa} />
        </label>
        <label className={`${labelClass} block sm:col-span-2`}>
          Address
          <textarea
            name="address"
            maxLength={500}
            rows={3}
            defaultValue={address ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.address} />
        </label>
        <label className={`${labelClass} block`}>
          Gender
          <input
            name="gender"
            maxLength={40}
            defaultValue={gender ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.gender} />
        </label>
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
        >
          {pending ? "Saving..." : "Update profile"}
        </button>
      </div>
    </form>
  );
}
