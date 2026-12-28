"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { CheckCircle2, KeyRound, LoaderCircle } from "lucide-react";
import { DashboardError } from "@/components/dashboard/dashboard-ui";
import { useScheduleTimestamp } from "@/components/dashboard/use-schedule-timestamp";
import { canStartTest, type SchedulableTest } from "@/lib/tests/schedule";
import {
  startTestWithAccessCode,
  verifyTestAccessCode,
  type CodeVerificationResult,
  type StartAttemptResult,
} from "./actions";

export function TestAccessGate({
  testId,
  testName,
  test,
  studentActive,
  totalQuestions,
  totalMarks,
}: {
  testId: string;
  testName: string;
  test: SchedulableTest & {
    duration_minutes: number;
    negative_marking: boolean;
    instructions: string | null;
  };
  studentActive: boolean;
  totalQuestions: number;
  totalMarks: number;
}) {
  const now = useScheduleTimestamp();

  if (!studentActive) {
    return (
      <DashboardError message="Your student account is not active. Contact your administrator." />
    );
  }

  if (now === null) {
    return (
      <div
        role="status"
        className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500"
      >
        Checking assessment schedule...
      </div>
    );
  }

  if (!canStartTest(test, now)) {
    return (
      <DashboardError message="This assessment is not open according to its schedule." />
    );
  }

  return (
    <AccessCodeEntry
      testId={testId}
      testName={testName}
      totalQuestions={totalQuestions}
      totalMarks={totalMarks}
      durationMinutes={test.duration_minutes}
      negativeMarking={test.negative_marking}
      instructions={test.instructions}
    />
  );
}

export function AccessCodeEntry({
  testId,
  testName,
  totalQuestions,
  totalMarks,
  durationMinutes,
  negativeMarking,
  instructions,
}: {
  testId: string;
  testName: string;
  totalQuestions: number;
  totalMarks: number;
  durationMinutes: number;
  negativeMarking: boolean;
  instructions: string | null;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [verification, setVerification] =
    useState<CodeVerificationResult | null>(null);
  const [startResult, setStartResult] = useState<StartAttemptResult | null>(null);
  const [checking, startChecking] = useTransition();
  const [starting, setStarting] = useState(false);

  function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVerification(null);
    setStartResult(null);
    startChecking(async () => {
      const result = await verifyTestAccessCode(testId, code);
      setVerification(result);
    });
  }

  function handleStart() {
    if (!verification?.success || !code.trim()) return;
    setStartResult(null);
    setStarting(true);
    void (async () => {
      try {
        if (!document.fullscreenElement) {
          if (
            !document.fullscreenEnabled ||
            typeof document.documentElement.requestFullscreen !== "function"
          ) {
            setStartResult({
              success: false,
              message:
                "Full-screen mode is unavailable in this browser. Use a current desktop browser and allow full-screen access.",
            });
            return;
          }
          await document.documentElement.requestFullscreen();
        }
        if (!document.fullscreenElement) {
          setStartResult({
            success: false,
            message:
              "Full-screen mode was not entered. Please allow full-screen mode and try again.",
          });
          return;
        }

        try {
          window.sessionStorage.setItem(
            `synsphere-exam-fullscreen:pending:${testId}`,
            "entered",
          );
        } catch {
          setStartResult({
            success: false,
            message:
              "This browser could not preserve the full-screen session state. Enable browser storage and try again.",
          });
          await document.exitFullscreen().catch(() => undefined);
          return;
        }

        const result = await startTestWithAccessCode(testId, code);
        if (!result.success || !result.attemptId) {
          setStartResult(result);
          window.sessionStorage.removeItem(
            `synsphere-exam-fullscreen:pending:${testId}`,
          );
          if (document.fullscreenElement) {
            await document.exitFullscreen().catch(() => undefined);
          }
          return;
        }
        try {
          window.sessionStorage.removeItem(
            `synsphere-exam-fullscreen:pending:${testId}`,
          );
          window.sessionStorage.setItem(
            `synsphere-exam-fullscreen:${result.attemptId}`,
            "entered",
          );
        } catch {
          // Full-screen change events remain the primary exit signal.
        }
        router.replace(
          `/student/tests/${testId}/attempt?attemptId=${encodeURIComponent(result.attemptId)}`,
        );
      } catch {
        setStartResult({
          success: false,
          message:
            "Full-screen entry or examination startup failed. Your attempt has not been confirmed; please try again.",
        });
        try {
          window.sessionStorage.removeItem(
            `synsphere-exam-fullscreen:pending:${testId}`,
          );
        } catch {
          // The attempt route will validate the session state before continuing.
        }
        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => undefined);
        }
      } finally {
        setStarting(false);
      }
    })();
  }

  const pending = checking || starting;

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-6 flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#3B82F6]">
          <KeyRound size={20} />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[#3B82F6]">
            Assessment access
          </p>
          <h2 className="mt-1 break-words text-lg font-bold text-[#0A1F44]">
            {testName}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter the college access code provided by your college.
          </p>
        </div>
      </div>

      <form onSubmit={handleVerify}>
        <label
          htmlFor="college-access-code"
          className="block text-sm font-semibold text-slate-700"
        >
          College access code
        </label>
        <input
          id="college-access-code"
          name="accessCode"
          type="text"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setVerification(null);
            setStartResult(null);
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          minLength={6}
          maxLength={30}
          disabled={pending}
          placeholder="Enter your code"
          className="mt-2 w-full rounded-lg border border-[#cbd6e3] px-3 py-3 font-mono text-sm uppercase tracking-wide outline-none transition focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
        />

        {verification && !verification.success && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {verification.message}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            disabled={pending || starting || code.trim().length < 6}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#3B82F6] px-4 py-3 text-sm font-semibold text-[#2563eb] transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checking && <LoaderCircle className="animate-spin" size={17} />}
            {checking ? "Verifying..." : "Verify code"}
          </button>
        </div>
      </form>

      {verification?.success && (
        <div className="mt-6 space-y-4">
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <div className="flex items-start gap-2">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
              <div>
                <h3 className="font-bold">IMPORTANT EXAMINATION INSTRUCTIONS</h3>
                <ol className="mt-2 list-decimal space-y-1 pl-5 leading-6">
                  <li>This examination must be completed in full-screen mode.</li>
                  <li>Do not exit full-screen mode during the examination.</li>
                  <li>If you exit full-screen mode, your examination will be automatically submitted.</li>
                  <li>Your answers saved up to that point will be submitted for evaluation.</li>
                  <li>You cannot restart the same attempt after automatic submission.</li>
                  <li>Ensure your internet connection is stable before starting.</li>
                </ol>
              </div>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-500">Questions</dt>
              <dd className="mt-1 font-semibold text-[#0A1F44]">{totalQuestions}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Duration</dt>
              <dd className="mt-1 font-semibold text-[#0A1F44]">{durationMinutes} min</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Total marks</dt>
              <dd className="mt-1 font-semibold text-[#0A1F44]">
                {totalMarks.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Negative marking</dt>
              <dd className="mt-1 font-semibold text-[#0A1F44]">
                {negativeMarking ? "Enabled" : "None"}
              </dd>
            </div>
          </dl>
          {instructions && (
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-[#0A1F44]">
                Additional instructions
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {instructions}
              </p>
            </div>
          )}
          {startResult && !startResult.success && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {startResult.message}
            </p>
          )}
          <button
            type="button"
            onClick={handleStart}
            disabled={pending || starting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {starting && <LoaderCircle className="animate-spin" size={17} />}
            {starting ? "Entering examination..." : "Start Examination"}
          </button>
        </div>
      )}
      <Link
        href="/student/dashboard"
        className="mt-4 inline-flex text-sm font-semibold text-[#3B82F6] underline underline-offset-2"
      >
        Return to dashboard
      </Link>
    </section>
  );
}
