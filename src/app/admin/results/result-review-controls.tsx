"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, LoaderCircle, Send, XCircle } from "lucide-react";
import {
  publishResultAction,
  reviewResultAction,
} from "./actions";

export function ResultReviewControls({
  resultId,
  approvalStatus,
  isPublished,
  administrativeNotes,
}: {
  resultId: string;
  approvalStatus: "pending" | "approved" | "rejected";
  isPublished: boolean;
  administrativeNotes: string | null;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(administrativeNotes ?? "");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function review(decision: "approved" | "rejected") {
    if (pending) return;
    if (
      decision === "rejected" &&
      !window.confirm("Reject this result? It will not be visible to the student.")
    ) {
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      const result = await reviewResultAction({
        resultId,
        decision,
        administrativeNotes: notes,
      });
      setNotice(result);
      if (result.success) router.refresh();
    } catch {
      setNotice({
        success: false,
        message: "The review action could not be completed. Please retry.",
      });
    } finally {
      setPending(false);
    }
  }

  async function publish() {
    if (
      pending ||
      !window.confirm(
        "Publish this approved result? The student will be able to view it.",
      )
    ) {
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      const result = await publishResultAction({ resultId });
      setNotice(result);
      if (result.success) router.refresh();
    } catch {
      setNotice({
        success: false,
        message: "The result could not be published. Please retry.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-bold text-[#0A1F44]">Approval and publication</h2>
      {approvalStatus === "pending" ? (
        <>
          <label
            htmlFor="administrative-notes"
            className="mt-4 block text-sm font-semibold text-slate-700"
          >
            Administrator remarks
          </label>
          <textarea
            id="administrative-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={2000}
            rows={4}
            disabled={pending}
            placeholder="Optional review notes"
            className="mt-2 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void review("approved")}
              disabled={pending}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {pending ? (
                <LoaderCircle className="animate-spin" size={16} />
              ) : (
                <CheckCircle2 size={16} />
              )}
              Approve result
            </button>
            <button
              type="button"
              onClick={() => void review("rejected")}
              disabled={pending}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <XCircle size={16} /> Reject result
            </button>
          </div>
        </>
      ) : approvalStatus === "approved" && !isPublished ? (
        <div className="mt-4">
          <p className="text-sm text-emerald-800">
            Approved. Student access remains disabled until you publish.
          </p>
          <button
            type="button"
            onClick={() => void publish()}
            disabled={pending}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
          >
            {pending ? (
              <LoaderCircle className="animate-spin" size={16} />
            ) : (
              <Send size={16} />
            )}
            Publish result
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-600">
          {isPublished
            ? "This result has been published to the student."
            : "This result was rejected and cannot be published."}
        </p>
      )}

      {notice && (
        <p
          role={notice.success ? "status" : "alert"}
          className={`mt-4 rounded-lg px-3 py-2.5 text-sm ${
            notice.success
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.message}
        </p>
      )}
    </section>
  );
}
