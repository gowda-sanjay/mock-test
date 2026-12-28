"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { CheckCircle2, Clock3, LoaderCircle, RotateCcw, Send } from "lucide-react";
import { portalBranding } from "@/lib/branding";
import {
  saveExamAnswer,
  submitExamAttempt,
  type SubmitExamResult,
} from "./actions";

export type ExamQuestion = {
  id: string;
  text: string;
  marks: number;
  options: Array<{ id: string; text: string }>;
};

type AnswerDraft = {
  selectedOptionId: string | null;
  markedForReview: boolean;
};

type AnswerMap = Record<string, AnswerDraft>;

const draftEventName = "synsphere-exam-draft-updated";

function readFullscreenSessionStatus(
  attemptId: string,
): "entered" | "missing" | "unavailable" {
  try {
    return window.sessionStorage.getItem(
      `synsphere-exam-fullscreen:${attemptId}`,
    ) === "entered"
      ? "entered"
      : "missing";
  } catch {
    return "unavailable";
  }
}

function readDraft(key: string, fallback: string) {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function subscribeDraft(key: string, onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(draftEventName, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(draftEventName, onChange);
  };
}

function normalizeAnswers(
  serialized: string,
  initialAnswers: AnswerMap,
  questions: ExamQuestion[],
): AnswerMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    return initialAnswers;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return initialAnswers;
  }

  const stored = parsed as Record<string, unknown>;
  const normalized: AnswerMap = {};
  for (const question of questions) {
    const value = stored[question.id];
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      if (initialAnswers[question.id]) {
        normalized[question.id] = initialAnswers[question.id];
      }
      continue;
    }
    const draft = value as Record<string, unknown>;
    const selectedOptionId =
      typeof draft.selectedOptionId === "string" &&
      question.options.some((option) => option.id === draft.selectedOptionId)
        ? draft.selectedOptionId
        : null;
    const markedForReview = draft.markedForReview === true;
    if (selectedOptionId || markedForReview) {
      normalized[question.id] = { selectedOptionId, markedForReview };
    }
  }
  return normalized;
}

function formatRemaining(seconds: number | null) {
  if (seconds === null) return "--:--";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function answerSnapshot(answers: AnswerMap, questions: ExamQuestion[]) {
  return questions.map((question) => ({
    question_id: question.id,
    selected_option_id: answers[question.id]?.selectedOptionId ?? null,
    marked_for_review: answers[question.id]?.markedForReview ?? false,
  }));
}

function confirmedSubmission(result: SubmitExamResult) {
  return result.success;
}

export function ExamInterface({
  attemptId,
  testName,
  studentName,
  initialRemainingSeconds,
  questions,
  totalMarks,
  negativeMarking,
  initialAnswers,
}: {
  attemptId: string;
  testName: string;
  studentName: string;
  initialRemainingSeconds: number;
  questions: ExamQuestion[];
  totalMarks: number;
  negativeMarking: boolean;
  initialAnswers: AnswerMap;
}) {
  const router = useRouter();
  const draftKey = `synsphere-exam-draft:${attemptId}`;
  const initialSerialized = useMemo(
    () => JSON.stringify(initialAnswers),
    [initialAnswers],
  );
  const getSnapshot = useCallback(
    () => readDraft(draftKey, initialSerialized),
    [draftKey, initialSerialized],
  );
  const getServerSnapshot = useCallback(
    () => initialSerialized,
    [initialSerialized],
  );
  const subscribe = useCallback(
    (onChange: () => void) => subscribeDraft(draftKey, onChange),
    [draftKey],
  );
  const storedAnswers = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const getFullscreenSnapshot = useCallback(
    () => readFullscreenSessionStatus(attemptId),
    [attemptId],
  );
  const fullscreenSessionStatus = useSyncExternalStore(
    useCallback(() => () => undefined, []),
    getFullscreenSnapshot,
    () => "missing",
  );
  const answers = useMemo(
    () => normalizeAnswers(storedAnswers, initialAnswers, questions),
    [storedAnswers, initialAnswers, questions],
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<
    "saved" | "saving" | "retrying"
  >("saved");
  const [submitting, setSubmitting] = useState(false);
  const [submissionLocked, setSubmissionLocked] = useState(false);
  const [submissionMessage, setSubmissionMessage] = useState("");
  const [showSubmitDialog, setShowSubmitDialog] = useState(false);
  const [notice, setNotice] = useState("");
  const pendingAnswersRef = useRef(new Map<string, AnswerDraft>());
  const saveWorkerRef = useRef<Promise<void> | null>(null);
  const answersRef = useRef<AnswerMap>(initialAnswers);
  const runSaveQueueRef = useRef<() => Promise<void>>(
    () => Promise.resolve(),
  );
  const submitLockRef = useRef(false);
  const mountedRef = useRef(false);
  const submitRef = useRef<(reason: "manual" | "time_expired" | "fullscreen_exit") => void>(
    () => undefined,
  );
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentQuestion = questions[currentIndex];
  const currentAnswer = answers[currentQuestion.id] ?? {
    selectedOptionId: null,
    markedForReview: false,
  };
  const answeredCount = questions.filter(
    (question) => answers[question.id]?.selectedOptionId,
  ).length;
  const reviewCount = questions.filter(
    (question) => answers[question.id]?.markedForReview,
  ).length;

  const runSaveQueue = useCallback(() => {
    if (saveWorkerRef.current) return saveWorkerRef.current;
    const worker = (async () => {
      while (mountedRef.current && pendingAnswersRef.current.size > 0) {
        const next = pendingAnswersRef.current.entries().next().value as
          | [string, AnswerDraft]
          | undefined;
        if (!next) break;
        const [questionId, answer] = next;
        let result: Awaited<ReturnType<typeof saveExamAnswer>>;
        try {
          result = await saveExamAnswer({
            attemptId,
            questionId,
            selectedOptionId: answer.selectedOptionId,
            markedForReview: answer.markedForReview,
          });
        } catch {
          result = { outcome: "error", message: "Unable to save. Retrying..." };
        }

        if (result.outcome === "saved") {
          if (pendingAnswersRef.current.get(questionId) === answer) {
            pendingAnswersRef.current.delete(questionId);
          }
          if (pendingAnswersRef.current.size === 0) setSaveStatus("saved");
          continue;
        }
        if (result.outcome === "expired" || result.outcome === "submitted") {
          pendingAnswersRef.current.clear();
          router.refresh();
          return;
        }

        setSaveStatus("retrying");
        await new Promise<void>((resolve) => setTimeout(resolve, 1500));
      }
    })();
    saveWorkerRef.current = worker;
    void worker.finally(() => {
      saveWorkerRef.current = null;
      if (mountedRef.current && pendingAnswersRef.current.size > 0) {
        void runSaveQueueRef.current();
      }
    });
    return worker;
  }, [attemptId, router]);

  useEffect(() => {
    runSaveQueueRef.current = runSaveQueue;
  }, [runSaveQueue]);

  const persistAnswer = useCallback(
    (questionId: string, answer: AnswerDraft) => {
      const nextAnswers = { ...answersRef.current, [questionId]: answer };
      answersRef.current = nextAnswers;
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(nextAnswers));
        window.dispatchEvent(new Event(draftEventName));
      } catch {
        setNotice("Local recovery storage is unavailable. Keep this page open.");
      }
      pendingAnswersRef.current.set(questionId, answer);
      setSaveStatus("saving");
      void runSaveQueue();
    },
    [draftKey, runSaveQueue],
  );

  const performSubmit = useCallback(
    async (reason: "manual" | "time_expired" | "fullscreen_exit") => {
      if (submitLockRef.current) return;
      submitLockRef.current = true;
      setSubmissionLocked(true);
      setSubmitting(true);
      setSubmissionMessage(
        reason === "fullscreen_exit"
          ? "Your examination has been automatically submitted because you exited full-screen mode."
          : reason === "time_expired"
            ? "Time is up. Submitting your saved answers..."
            : "Submitting your examination...",
      );

      try {
        const result = await submitExamAttempt({
          attemptId,
          reason,
          answers: answerSnapshot(answersRef.current, questions),
        });
        if (confirmedSubmission(result)) {
          try {
            window.localStorage.removeItem(draftKey);
            window.sessionStorage.removeItem(`synsphere-exam-fullscreen:${attemptId}`);
            window.dispatchEvent(new Event(draftEventName));
          } catch {
            setNotice("The submitted examination recovery data could not be cleared.");
          }
          router.refresh();
          return;
        }
        setSubmissionMessage(result.message);
        submitLockRef.current = false;
        setSubmitting(false);
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        retryTimerRef.current = setTimeout(() => {
          if (mountedRef.current) void submitRef.current(reason);
        }, 2000);
      } catch {
        setSubmissionMessage(
          "Your submission is pending. Keep this page open and retry; your saved answers are preserved.",
        );
        submitLockRef.current = false;
        setSubmitting(false);
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        retryTimerRef.current = setTimeout(() => {
          if (mountedRef.current) void submitRef.current(reason);
        }, 2000);
      }
    },
    [attemptId, draftKey, questions, router],
  );

  useEffect(() => {
    submitRef.current = (reason) => {
      void performSubmit(reason);
    };
  }, [performSubmit]);

  useEffect(() => {
    mountedRef.current = true;
    answersRef.current = answers;
    for (const question of questions) {
      const restored = answers[question.id];
      const saved = initialAnswers[question.id];
      if (
        restored &&
        (restored.selectedOptionId !== (saved?.selectedOptionId ?? null) ||
          restored.markedForReview !== (saved?.markedForReview ?? false))
      ) {
        pendingAnswersRef.current.set(question.id, restored);
      }
    }
    if (pendingAnswersRef.current.size > 0) {
      setSaveStatus("saving");
      void runSaveQueue();
    }
  }, [answers, initialAnswers, questions, runSaveQueue]);

  useEffect(() => {
    mountedRef.current = true;
    const deadline = performance.now() + initialRemainingSeconds * 1000;
    const updateTimer = () => {
      const remaining = Math.max(
        0,
        Math.ceil((deadline - performance.now()) / 1000),
      );
      setRemainingSeconds(remaining);
      if (remaining === 0) submitRef.current("time_expired");
    };
    const timer = setInterval(updateTimer, 250);
    const firstTimer = setTimeout(updateTimer, 0);

    let hadFullscreen = Boolean(document.fullscreenElement);
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        hadFullscreen = true;
        return;
      }
      if (hadFullscreen) {
        setSubmissionMessage(
          "Your examination has been automatically submitted because you exited full-screen mode.",
        );
        submitRef.current("fullscreen_exit");
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);

    const onOnline = () => {
      if (pendingAnswersRef.current.size > 0) void runSaveQueue();
    };
    window.addEventListener("online", onOnline);

    return () => {
      mountedRef.current = false;
      clearInterval(timer);
      clearTimeout(firstTimer);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("online", onOnline);
    };
  }, [
    attemptId,
    initialRemainingSeconds,
    runSaveQueue,
  ]);

  useEffect(() => {
    if (
      (fullscreenSessionStatus === "entered" ||
        fullscreenSessionStatus === "unavailable") &&
      !document.fullscreenElement
    ) {
      const exitTimer = setTimeout(() => {
        if (mountedRef.current && !document.fullscreenElement) {
          submitRef.current("fullscreen_exit");
        }
      }, 0);
      return () => clearTimeout(exitTimer);
    }
  }, [fullscreenSessionStatus]);

  function setSelectedOption(optionId: string | null) {
    persistAnswer(currentQuestion.id, {
      ...currentAnswer,
      selectedOptionId: optionId,
    });
  }

  function toggleReview() {
    persistAnswer(currentQuestion.id, {
      ...currentAnswer,
      markedForReview: !currentAnswer.markedForReview,
    });
  }

  function selectQuestion(index: number) {
    setCurrentIndex(index);
  }

  function submitManually() {
    setShowSubmitDialog(false);
    submitRef.current("manual");
  }

  const remainingLabel = formatRemaining(remainingSeconds);
  const timerUrgent = (remainingSeconds ?? 0) <= 60;

  return (
    <main className="min-h-screen bg-[#FAFAFA] text-slate-800">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src={portalBranding.academy.logoPath}
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold uppercase tracking-wide text-[#3B82F6]">
                SynKode Assessment Portal · Assessment in progress
              </p>
              <h1 className="truncate text-base font-bold text-[#0A1F44] sm:text-lg">
                {testName}
              </h1>
              <p className="truncate text-xs text-slate-500">{studentName}</p>
              <p className="truncate text-[10px] text-slate-500">
                Powered by{" "}
                <a
                  href={portalBranding.company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#2563eb] hover:underline"
                >
                  {portalBranding.company.name}
                </a>{" "}
                · Operated under{" "}
                <a
                  href={portalBranding.academy.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#2563eb] hover:underline"
                >
                  {portalBranding.academy.name}
                </a>
              </p>
            </div>
          </div>
          <div
            role="timer"
            aria-live="off"
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-lg font-bold tabular-nums ${
              timerUrgent
                ? "bg-red-50 text-red-700"
                : "bg-blue-50 text-[#0A1F44]"
            }`}
          >
            <Clock3 size={18} />
            {remainingLabel}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:py-8">
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <p className="text-sm font-semibold text-[#0A1F44]">
              Question {currentIndex + 1} of {questions.length}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <span className="text-emerald-700">{answeredCount} answered</span>
              <span className="text-slate-500">
                {questions.length - answeredCount} unanswered
              </span>
              <span className="text-amber-700">{reviewCount} for review</span>
            </div>
          </div>

          {submissionMessage && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
            >
              {submissionMessage}
            </div>
          )}
          {notice && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
            >
              {notice}
            </div>
          )}
          {fullscreenSessionStatus === "unavailable" && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
            >
              Full-screen session state could not be restored. Your examination
              will be automatically submitted if full-screen mode is no longer
              active.
            </div>
          )}

          <article className="min-h-[380px] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="whitespace-pre-wrap text-base font-semibold leading-7 text-[#0A1F44] sm:text-lg">
                {currentQuestion.text}
              </h2>
              <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {currentQuestion.marks} marks
              </span>
            </div>
            <fieldset className="space-y-3">
              <legend className="sr-only">Answer options</legend>
              {currentQuestion.options.map((option, index) => (
                <label
                  key={option.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                    currentAnswer.selectedOptionId === option.id
                      ? "border-[#3B82F6] bg-blue-50 ring-1 ring-blue-100"
                      : "border-slate-200 hover:border-blue-200 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name={`answer-${currentQuestion.id}`}
                    value={option.id}
                    checked={currentAnswer.selectedOptionId === option.id}
                    onChange={() => setSelectedOption(option.id)}
                    disabled={submissionLocked}
                    className="mt-1 size-4 accent-[#3B82F6]"
                  />
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {option.text}
                  </span>
                </label>
              ))}
            </fieldset>
          </article>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <p role="status" aria-live="polite" className="text-xs text-slate-500">
              {saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "retrying"
                  ? "Unable to save. Retrying..."
                  : "Saved"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedOption(null)}
                disabled={!currentAnswer.selectedOptionId || submissionLocked}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Clear Answer
              </button>
              <button
                type="button"
                aria-pressed={currentAnswer.markedForReview}
                onClick={toggleReview}
                disabled={submissionLocked}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${
                  currentAnswer.markedForReview
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-slate-300 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <RotateCcw size={15} />
                {currentAnswer.markedForReview ? "Marked for Review" : "Mark for Review"}
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))}
              disabled={currentIndex === 0 || submissionLocked}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() =>
                setCurrentIndex((index) => Math.min(questions.length - 1, index + 1))
              }
              disabled={currentIndex === questions.length - 1 || submissionLocked}
              className="rounded-lg bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </section>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-28">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-[#0A1F44]">Question navigator</h2>
              <p className="mt-1 text-xs text-slate-500">
                {totalMarks.toLocaleString(undefined, { maximumFractionDigits: 2 })} total marks
                {negativeMarking ? " · negative marking enabled" : ""}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
              <CheckCircle2 size={14} /> {answeredCount}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-5">
            {questions.map((question, index) => {
              const answer = answers[question.id];
              const answered = Boolean(answer?.selectedOptionId);
              const marked = Boolean(answer?.markedForReview);
              return (
                <button
                  key={question.id}
                  type="button"
                  aria-label={`Go to question ${index + 1}${answered ? ", answered" : ", unanswered"}${marked ? ", marked for review" : ""}`}
                  aria-current={index === currentIndex ? "step" : undefined}
                  onClick={() => selectQuestion(index)}
                  disabled={submissionLocked}
                  className={`relative grid aspect-square place-items-center rounded-lg border text-sm font-semibold transition ${
                    index === currentIndex
                      ? "border-[#0A1F44] bg-[#0A1F44] text-white"
                      : marked
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : answered
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300"
                  }`}
                >
                  {index + 1}
                  {marked && (
                    <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-amber-500" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <p><span className="mr-2 inline-block size-2 rounded-full bg-emerald-500" />Answered</p>
            <p><span className="mr-2 inline-block size-2 rounded-full bg-slate-300" />Unanswered</p>
            <p><span className="mr-2 inline-block size-2 rounded-full bg-amber-500" />Marked for review</p>
          </div>
          <button
            type="button"
            onClick={() => setShowSubmitDialog(true)}
            disabled={submissionLocked}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A1F44] px-4 py-3 text-sm font-semibold text-white hover:bg-[#123b70] disabled:opacity-50"
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" size={17} />
            ) : (
              <Send size={16} />
            )}
            {submitting ? "Submitting..." : "Submit Examination"}
          </button>
        </aside>
      </div>

      {showSubmitDialog && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4"
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-submit-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 id="exam-submit-title" className="text-lg font-bold text-[#0A1F44]">
              Submit examination?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              You have answered {answeredCount} of {questions.length} questions.
              Unanswered questions will be submitted as blank. You cannot change
              your answers after submission.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSubmitDialog(false)}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Continue Exam
              </button>
              <button
                type="button"
                onClick={submitManually}
                className="rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70]"
              >
                Submit Now
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
