"use client";

import {
  useActionState,
  useEffect,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { LoaderCircle } from "lucide-react";
import { registerStudentAction } from "./actions";
import type { RegistrationActionState } from "@/lib/validations/auth";
import { z } from "zod";

const initialState: RegistrationActionState = {
  status: "idle",
  message: "",
};

type RegistrationField =
  | "fullName"
  | "contactNumber"
  | "email"
  | "qualification"
  | "department"
  | "semester"
  | "cgpa";

type RegistrationDraft = Record<
  | "fullName"
  | "contactNumber"
  | "email"
  | "qualification"
  | "department"
  | "semester"
  | "cgpa"
  | "address"
  | "gender",
  string
>;

const draftStorageKey = "synkode.registration.draft.v1";
const registrationDraftSchema = z.object({
  fullName: z.string().max(120),
  contactNumber: z.string().max(20),
  email: z.email().max(254),
  qualification: z.string().max(100),
  department: z.string().max(100),
  semester: z.string().max(30),
  cgpa: z.string().max(5),
  address: z.string().max(500),
  gender: z.string().max(40),
});

function subscribeToRegistrationDraft(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function getRegistrationDraftSnapshot() {
  try {
    return window.sessionStorage.getItem(draftStorageKey);
  } catch {
    return null;
  }
}

function getServerRegistrationDraftSnapshot() {
  return null;
}

function parseRegistrationDraft(value: string | null): RegistrationDraft | null {
  if (!value) return null;
  try {
    const parsed = registrationDraftSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function TextField({
  state,
  name,
  label,
  pending,
  value,
  onChange,
  type = "text",
  ...props
}: {
  state: RegistrationActionState;
  name: RegistrationField;
  label: string;
  pending: boolean;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  type?: "text" | "email" | "tel";
  autoComplete?: string;
  maxLength?: number;
  placeholder?: string;
}) {
  const error = state.fieldErrors?.[name]?.[0];
  const id = `register-${name}`;

  return (
    <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
      {label}
      <input
        id={id}
        name={name}
        type={type}
        required
        autoComplete={props.autoComplete}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        value={value}
        onChange={onChange}
        disabled={pending}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-1.5 w-full rounded-lg border border-[#cbd6e3] bg-white px-3 py-2.5 font-normal outline-none transition focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 aria-invalid:border-red-400"
      />
      {error && (
        <span id={`${id}-error`} className="mt-1 block text-xs font-normal text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}

export function RegistrationForm({
  initialEmail,
  restoreDraft,
}: {
  initialEmail: string;
  restoreDraft: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    registerStudentAction,
    initialState,
  );
  const [draft, setDraft] = useState<RegistrationDraft>({
    fullName: "",
    contactNumber: "",
    email: initialEmail,
    qualification: "",
    department: "",
    semester: "",
    cgpa: "",
    address: "",
    gender: "",
  });
  const storedDraft = useSyncExternalStore(
    subscribeToRegistrationDraft,
    getRegistrationDraftSnapshot,
    getServerRegistrationDraftSnapshot,
  );
  const restoredDraft = restoreDraft
    ? parseRegistrationDraft(storedDraft)
    : null;
  const values = {
    ...draft,
    ...restoredDraft,
    ...state.values,
  };

  useEffect(() => {
    if (restoreDraft && storedDraft !== null) {
      try {
        sessionStorage.removeItem(draftStorageKey);
      } catch {
        console.error("Registration draft could not be cleared");
      }
    }
  }, [restoreDraft, storedDraft]);

  function updateDraft(name: keyof RegistrationDraft, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      [
        "fullName",
        "contactNumber",
        "email",
        "qualification",
        "department",
        "semester",
        "cgpa",
        "address",
        "gender",
      ].map((name) => [name, String(form.get(name) ?? "")]),
    );
    try {
      sessionStorage.setItem(draftStorageKey, JSON.stringify(values));
    } catch {
      console.error("Registration draft could not be saved for email changes");
    }
  }

  return (
    <form action={formAction} onSubmit={saveDraft} className="w-full max-w-2xl">
      <div className="mb-6">
        <p className="text-sm font-bold text-[#1769e0]">Student registration</p>
        <h2 className="mt-2 text-3xl font-bold text-[#0A1F44]">
          Create your account
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Register with your personal and academic details. A college access
          code is only needed when you start a test.
        </p>
      </div>

      {state.message && (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {state.message}
        </div>
      )}

      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            state={state}
            pending={pending}
            name="fullName"
            label="Full name"
            value={values.fullName}
            onChange={(event) => updateDraft("fullName", event.currentTarget.value)}
            autoComplete="name"
            maxLength={120}
            placeholder="Enter your full name"
          />
        </div>
        <TextField
          state={state}
          pending={pending}
          name="contactNumber"
          label="Mobile number"
          value={values.contactNumber}
          onChange={(event) => updateDraft("contactNumber", event.currentTarget.value)}
          type="tel"
          autoComplete="tel"
          maxLength={10}
          placeholder="10-digit mobile number"
        />
        <TextField
          state={state}
          pending={pending}
          name="email"
          label="Gmail address"
          value={values.email}
          onChange={(event) => updateDraft("email", event.currentTarget.value)}
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder="name@gmail.com"
        />
        <TextField
          state={state}
          pending={pending}
          name="qualification"
          label="Qualification"
          value={values.qualification}
          onChange={(event) => updateDraft("qualification", event.currentTarget.value)}
          maxLength={100}
          placeholder="e.g. Bachelor of Technology"
        />
        <TextField
          state={state}
          pending={pending}
          name="department"
          label="Department"
          value={values.department}
          onChange={(event) => updateDraft("department", event.currentTarget.value)}
          maxLength={100}
          placeholder="e.g. Computer Science"
        />
        <TextField
          state={state}
          pending={pending}
          name="semester"
          label="Semester / year"
          value={values.semester}
          onChange={(event) => updateDraft("semester", event.currentTarget.value)}
          maxLength={30}
          placeholder="e.g. Semester 5"
        />
        <TextField
          state={state}
          pending={pending}
          name="cgpa"
          label="CGPA (0-10)"
          value={values.cgpa}
          onChange={(event) => updateDraft("cgpa", event.currentTarget.value)}
          maxLength={5}
          placeholder="e.g. 8.25"
        />
        <label
          htmlFor="register-gender"
          className="block text-sm font-semibold text-slate-700"
        >
          Gender
          <select
            id="register-gender"
            name="gender"
            required
            value={values.gender}
            onChange={(event) => updateDraft("gender", event.currentTarget.value)}
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors?.gender?.[0])}
            className="mt-1.5 w-full rounded-lg border border-[#cbd6e3] bg-white px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 aria-invalid:border-red-400"
          >
            <option value="" disabled>
              Select an option
            </option>
            <option>Female</option>
            <option>Male</option>
            <option>Non-binary</option>
            <option>Prefer not to say</option>
          </select>
          {state.fieldErrors?.gender?.[0] && (
            <span className="mt-1 block text-xs font-normal text-red-600">
              {state.fieldErrors.gender[0]}
            </span>
          )}
        </label>

        <label
          htmlFor="register-address"
          className="block text-sm font-semibold text-slate-700 sm:col-span-2"
        >
          Address
          <textarea
            id="register-address"
            name="address"
            rows={3}
            required
            maxLength={500}
            value={values.address}
            onChange={(event) => updateDraft("address", event.currentTarget.value)}
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors?.address?.[0])}
            className="mt-1.5 w-full resize-y rounded-lg border border-[#cbd6e3] bg-white px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 aria-invalid:border-red-400"
          />
          {state.fieldErrors?.address?.[0] && (
            <span className="mt-1 block text-xs font-normal text-red-600">
              {state.fieldErrors.address[0]}
            </span>
          )}
        </label>

        <label
          htmlFor="register-password"
          className="block text-sm font-semibold text-slate-700"
        >
          Password
          <input
            id="register-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors?.password?.[0])}
            className="mt-1.5 w-full rounded-lg border border-[#cbd6e3] bg-white px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 aria-invalid:border-red-400"
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">
            At least 8 characters, including an uppercase letter and a number.
          </span>
          {state.fieldErrors?.password?.[0] && (
            <span className="mt-1 block text-xs font-normal text-red-600">
              {state.fieldErrors.password[0]}
            </span>
          )}
        </label>

        <label
          htmlFor="register-confirm-password"
          className="block text-sm font-semibold text-slate-700"
        >
          Confirm password
          <input
            id="register-confirm-password"
            name="confirmPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors?.confirmPassword?.[0])}
            className="mt-1.5 w-full rounded-lg border border-[#cbd6e3] bg-white px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 aria-invalid:border-red-400"
          />
          {state.fieldErrors?.confirmPassword?.[0] && (
            <span className="mt-1 block text-xs font-normal text-red-600">
              {state.fieldErrors.confirmPassword[0]}
            </span>
          )}
        </label>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1769e0] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending && <LoaderCircle className="animate-spin" size={17} />}
        {pending ? "Creating account..." : "Create student account"}
      </button>
    </form>
  );
}
