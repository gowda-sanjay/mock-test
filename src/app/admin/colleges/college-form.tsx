"use client";

import { useActionState } from "react";
import { saveCollegeAction } from "./actions";
import type { FormActionState } from "@/lib/validations/college-management";

type CollegeFields = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
};

const initialState: FormActionState = { status: "idle", message: "" };

export function CollegeForm({
  college,
  onClose,
}: {
  college: CollegeFields | null;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    saveCollegeAction,
    initialState,
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="college-form-title"
        className="my-auto w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.15em] text-[#3B82F6]">
              College management
            </p>
            <h2 id="college-form-title" className="mt-1 text-xl font-bold text-[#0A1F44]">
              {college ? "Edit college" : "Add a college"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter the college information stored by the portal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        {state.message && (
          <div
            role={state.status === "error" ? "alert" : "status"}
            className={`mb-5 rounded-lg px-4 py-3 text-sm ${
              state.status === "error"
                ? "border border-red-200 bg-red-50 text-red-800"
                : "border border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {state.message}
          </div>
        )}

        <form action={formAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={college?.id ?? ""} />
          <label className="text-sm font-semibold text-slate-700">
            College name <span className="text-red-500">*</span>
            <input
              name="name"
              required
              minLength={2}
              maxLength={180}
              defaultValue={college?.name ?? ""}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
              placeholder="e.g. SynKode Institute of Technology"
            />
            {state.fieldErrors?.name?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.name[0]}
              </span>
            )}
          </label>
          <label className="text-sm font-semibold text-slate-700">
            College code <span className="text-red-500">*</span>
            <input
              name="code"
              required
              minLength={2}
              maxLength={30}
              defaultValue={college?.code ?? ""}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal uppercase outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
              placeholder="e.g. SKIT"
            />
            {state.fieldErrors?.code?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.code[0]}
              </span>
            )}
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Contact email
            <input
              name="contactEmail"
              type="email"
              maxLength={254}
              defaultValue={college?.contact_email ?? ""}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
              placeholder="admissions@college.edu"
            />
            {state.fieldErrors?.contactEmail?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.contactEmail[0]}
              </span>
            )}
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Contact number
            <input
              name="contactPhone"
              type="tel"
              maxLength={25}
              defaultValue={college?.contact_phone ?? ""}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
              placeholder="+91 98765 43210"
            />
            {state.fieldErrors?.contactPhone?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.contactPhone[0]}
              </span>
            )}
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Address
            <textarea
              name="address"
              maxLength={500}
              rows={3}
              defaultValue={college?.address ?? ""}
              className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
              placeholder="Street, area, city and postal code"
            />
            {state.fieldErrors?.address?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.address[0]}
              </span>
            )}
          </label>
          <div className="flex justify-end gap-3 pt-2 sm:col-span-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              {state.status === "success" ? "Done" : "Cancel"}
            </button>
            {state.status !== "success" && (
              <button
                type="submit"
                disabled={pending}
                className="rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending
                  ? "Saving..."
                  : college
                    ? "Save changes"
                    : "Add college"}
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
