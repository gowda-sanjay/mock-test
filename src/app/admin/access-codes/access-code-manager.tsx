"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Clipboard,
  Copy,
  KeyRound,
  Search,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import {
  generateAccessCodeAction,
  toggleAccessCodeStatusAction,
} from "./actions";
import type {
  FormActionState,
  MutationResult,
} from "@/lib/validations/college-management";

export type AccessCodeListItem = {
  id: string;
  college_id: string;
  college_name: string;
  college_code: string;
  code: string;
  expires_at: string | null;
  max_uses: number | null;
  usage_count: number;
  is_active: boolean;
  created_at: string;
};

export type ActiveCollegeOption = {
  id: string;
  name: string;
  code: string;
};

const initialState: FormActionState = { status: "idle", message: "" };

function formatDate(value: string | null) {
  if (!value) return "No expiry";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function CodeGenerator({ colleges }: { colleges: ActiveCollegeOption[] }) {
  const [state, formAction, pending] = useActionState(
    generateAccessCodeAction,
    initialState,
  );
  const [copyMessage, setCopyMessage] = useState("");

  async function copyGeneratedCode() {
    if (!state.accessCode) return;
    try {
      await navigator.clipboard.writeText(state.accessCode);
      setCopyMessage("Access code copied.");
    } catch {
      setCopyMessage("Could not copy automatically. Select and copy the code.");
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-cyan-50 text-cyan-700">
          <KeyRound size={19} />
        </span>
        <div>
          <h2 className="font-bold text-[#0A1F44]">Generate access code</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Codes are generated securely and linked to one active college.
          </p>
        </div>
      </div>

      {state.message && (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={`mb-4 rounded-lg px-3 py-2.5 text-sm ${
            state.status === "error"
              ? "border border-red-200 bg-red-50 text-red-800"
              : "border border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {state.message}
        </div>
      )}

      {state.accessCode && (
        <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-3">
          <label
            htmlFor="generated-access-code"
            className="text-xs font-semibold text-blue-900"
          >
            New college access code
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="generated-access-code"
              readOnly
              value={state.accessCode}
              className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-3 py-2 font-mono text-sm font-bold tracking-wide text-[#0A1F44]"
            />
            <button
              type="button"
              onClick={copyGeneratedCode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3 py-2 text-sm font-semibold text-white hover:bg-blue-600"
            >
              <Copy size={15} /> Copy
            </button>
          </div>
          {copyMessage && (
            <p role="status" className="mt-2 text-xs text-blue-800">
              {copyMessage}
            </p>
          )}
        </div>
      )}

      {colleges.length ? (
        <form action={formAction} className="space-y-4">
          <label className="block text-sm font-semibold text-slate-700">
            College <span className="text-red-500">*</span>
            <select
              name="collegeId"
              required
              defaultValue=""
              disabled={pending}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
            >
              <option value="" disabled>
                Select an active college
              </option>
              {colleges.map((college) => (
                <option key={college.id} value={college.id}>
                  {college.name} ({college.code})
                </option>
              ))}
            </select>
            {state.fieldErrors?.collegeId?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.collegeId[0]}
              </span>
            )}
          </label>

          <label className="block text-sm font-semibold text-slate-700">
            Expiry date and time
            <input
              name="expiresAt"
              type="datetime-local"
              disabled={pending}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
            />
            {state.fieldErrors?.expiresAt?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.expiresAt[0]}
              </span>
            )}
            <span className="mt-1 block text-xs font-normal text-slate-400">
              Leave blank for no expiry.
            </span>
          </label>

          <label className="block text-sm font-semibold text-slate-700">
            Maximum successful test starts
            <input
              name="maxUses"
              type="number"
              min={1}
              max={100000}
              step={1}
              disabled={pending}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
              placeholder="No limit"
            />
            {state.fieldErrors?.maxUses?.[0] && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {state.fieldErrors.maxUses[0]}
              </span>
            )}
          </label>

          <button
            type="submit"
            disabled={pending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <KeyRound size={16} />
            {pending ? "Generating..." : "Generate unique code"}
          </button>
        </form>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No active colleges available
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Activate or add a college before generating an access code.
          </p>
        </div>
      )}
    </section>
  );
}

export function AccessCodeManager({
  codes,
  colleges,
}: {
  codes: AccessCodeListItem[];
  colleges: ActiveCollegeOption[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<MutationResult | null>(null);
  const [copiedCode, setCopiedCode] = useState("");

  const filteredCodes = codes.filter((item) => {
    const searchText = search.trim().toLowerCase();
    const matchesSearch =
      !searchText ||
      [item.code, item.college_name, item.college_code]
        .join(" ")
        .toLowerCase()
        .includes(searchText);
    const matchesStatus =
      status === "all" ||
      (status === "active" ? item.is_active : !item.is_active);
    return matchesSearch && matchesStatus;
  });

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setNotice({ success: true, message: "Access code copied." });
    } catch {
      setNotice({
        success: false,
        message: "Could not copy automatically. Select and copy the access code.",
      });
    }
  }

  async function toggleStatus(code: AccessCodeListItem) {
    const action = code.is_active ? "deactivate" : "activate";
    if (!window.confirm(`Are you sure you want to ${action} this access code?`)) {
      return;
    }

    setPendingId(code.id);
    setNotice(null);
    try {
      const result = await toggleAccessCodeStatusAction(code.id);
      setNotice(result);
      if (result.success) router.refresh();
    } catch {
      setNotice({
        success: false,
        message: "Access-code status could not be changed. Please try again.",
      });
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,.025)]">
        <div className="border-b border-slate-100 p-4 sm:px-6">
          <h2 className="font-bold text-[#0A1F44]">College access codes</h2>
          <p className="mt-1 text-xs text-slate-500">
            {codes.length} {codes.length === 1 ? "code" : "codes"} across all colleges
          </p>
        </div>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:px-6">
          <label className="relative block flex-1">
            <span className="sr-only">Search access codes</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search code or college"
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label>
            <span className="sr-only">Filter access codes by status</span>
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as "all" | "active" | "inactive")
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm sm:w-36"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        </div>

        {notice && (
          <div
            role={notice.success ? "status" : "alert"}
            className={`mx-4 mt-4 rounded-lg px-4 py-3 text-sm sm:mx-6 ${
              notice.success
                ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {notice.message}
          </div>
        )}

        {filteredCodes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Access code</th>
                  <th className="px-4 py-3 font-semibold">College</th>
                  <th className="px-4 py-3 font-semibold">Usage</th>
                  <th className="px-4 py-3 font-semibold">Expiry</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCodes.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs font-bold tracking-wide text-[#0A1F44]">
                          {item.code}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCode(item.code)}
                          aria-label={`Copy access code ${item.code}`}
                          title="Copy code"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-blue-50 hover:text-[#3B82F6]"
                        >
                          {copiedCode === item.code ? (
                            <Check size={15} />
                          ) : (
                            <Clipboard size={15} />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate-800">
                        {item.college_name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.college_code}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-slate-700">
                      {item.usage_count}
                      <span className="text-slate-400">
                        {" "}
                        / {item.max_uses ?? "Unlimited"}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {formatDate(item.expires_at)}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          item.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {item.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        disabled={pendingId === item.id}
                        onClick={() => toggleStatus(item)}
                        aria-label={`${item.is_active ? "Deactivate" : "Activate"} code ${item.code}`}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                      >
                        {item.is_active ? (
                          <ToggleRight size={19} className="text-emerald-600" />
                        ) : (
                          <ToggleLeft size={19} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 py-10 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-slate-100 text-slate-400">
              <KeyRound size={20} />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-700">
              {codes.length ? "No codes match your filters" : "No access codes yet"}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
              {codes.length
                ? "Try a different search or status filter."
                : "Generate a college access code to enable student registration."}
            </p>
          </div>
        )}
      </section>
      <CodeGenerator colleges={colleges} />
    </div>
  );
}
