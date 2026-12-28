"use client";

import Link from "next/link";
import { useEffect } from "react";
import { CheckCircle2 } from "lucide-react";

export function SubmissionConfirmation({
  attemptId,
  submittedAt,
  reason,
}: {
  attemptId: string;
  submittedAt: string | null;
  reason: string | null;
}) {
  useEffect(() => {
    try {
      window.localStorage.removeItem(`synsphere-exam-draft:${attemptId}`);
      window.sessionStorage.removeItem(`synsphere-exam-fullscreen:${attemptId}`);
    } catch {
      // Submission is already complete; browser storage is only a local recovery aid.
    }
  }, [attemptId]);

  const message =
    reason === "fullscreen_exit"
      ? "Your examination has been automatically submitted because you exited full-screen mode."
      : reason === "time_expired"
        ? "Your examination has been automatically submitted because the time limit expired."
        : "Your examination has been submitted successfully.";

  return (
    <main className="grid min-h-screen place-items-center bg-[#FAFAFA] p-5">
      <section className="w-full max-w-xl rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-9">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 size={29} />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-widest text-[#3B82F6]">
          SynSphere · Examination submitted
        </p>
        <h1 className="mt-2 text-2xl font-bold text-[#0A1F44]">
          Submission confirmed
        </h1>
        <p role="status" className="mt-4 text-sm leading-6 text-slate-700">
          {message}
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Your responses are now pending evaluation and approval by the administrator.
        </p>
        {submittedAt && (
          <p className="mt-4 text-xs text-slate-500">
            Submitted{" "}
            {new Intl.DateTimeFormat("en", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(submittedAt))}
          </p>
        )}
        <Link
          href="/student/dashboard"
          className="mt-7 inline-flex items-center justify-center rounded-lg bg-[#0A1F44] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#123b70]"
        >
          Return to dashboard
        </Link>
      </section>
    </main>
  );
}
