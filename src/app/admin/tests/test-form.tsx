"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Clock3,
  Eye,
  LoaderCircle,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { questionCategories, questionDifficulties } from "@/lib/validations/questions";
import {
  saveTestAction,
  searchTestQuestions,
  type QuestionSearchResult,
  type TestFormActionState,
} from "./actions";

export type TestCollegeOption = {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
};

export type SelectedTestQuestion = QuestionSearchResult & {
  question_order: number;
  marks: number;
  is_active?: boolean;
};

export type TestFormValues = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  test_type: "instant" | "scheduled";
  status: "draft" | "published" | "completed" | "inactive";
  duration_minutes: number;
  passing_percentage: number;
  negative_marking: boolean;
  random_question_order: boolean;
  random_option_order: boolean;
  start_at: string | null;
  end_at: string | null;
  max_attempts: number;
  instructions: string | null;
  all_colleges: boolean;
};

const initialActionState: TestFormActionState = {
  status: "idle",
  message: "",
};

type TestPreviewValues = {
  title: string;
  description: string;
  category: string;
  testType: string;
  duration: string;
  passingPercentage: string;
  instructions: string;
  startAt: string;
  endAt: string;
  negativeMarking: boolean;
};

function toUtcDateTimeInput(value: string | null) {
  return value ? value.slice(0, 16) : "";
}

function utcDateTimeToIso(value: string) {
  if (!value) return "";
  const date = new Date(`${value}:00Z`);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function formatUtcDate(value: string) {
  return `${new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}

function fieldClassName() {
  return "mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100";
}

export function TestForm({
  initialTest,
  initialQuestions,
  colleges,
  initialCollegeIds,
  locked = false,
}: {
  initialTest: TestFormValues | null;
  initialQuestions: SelectedTestQuestion[];
  colleges: TestCollegeOption[];
  initialCollegeIds: string[];
  locked?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    saveTestAction,
    initialActionState,
  );
  const [selectedQuestions, setSelectedQuestions] =
    useState<SelectedTestQuestion[]>(initialQuestions);
  const [allColleges, setAllColleges] = useState(
    initialTest?.all_colleges ?? true,
  );
  const [selectedCollegeIds, setSelectedCollegeIds] =
    useState<string[]>(initialCollegeIds);
  const [startAtInput, setStartAtInput] = useState(() =>
    toUtcDateTimeInput(initialTest?.start_at ?? null),
  );
  const [endAtInput, setEndAtInput] = useState(() =>
    toUtcDateTimeInput(initialTest?.end_at ?? null),
  );
  const [questionSearch, setQuestionSearch] = useState("");
  const [questionCategory, setQuestionCategory] = useState("");
  const [questionDifficulty, setQuestionDifficulty] = useState("");
  const [questionMarksMin, setQuestionMarksMin] = useState("");
  const [questionMarksMax, setQuestionMarksMax] = useState("");
  const [questionPage, setQuestionPage] = useState(1);
  const [questionTotalCount, setQuestionTotalCount] = useState(0);
  const [searchResults, setSearchResults] = useState<QuestionSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectionError, setSelectionError] = useState("");
  const [searchPending, setSearchPending] = useState(false);
  const [searchRevision, setSearchRevision] = useState(0);
  const searchRequestId = useRef(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [previewValues, setPreviewValues] = useState<TestPreviewValues>({
    title: initialTest?.title ?? "",
    description: initialTest?.description ?? "",
    category: initialTest?.category ?? "",
    testType: initialTest?.test_type ?? "instant",
    duration: String(initialTest?.duration_minutes ?? 60),
    passingPercentage: String(initialTest?.passing_percentage ?? 40),
    instructions: initialTest?.instructions ?? "",
    startAt: initialTest?.start_at ?? "",
    endAt: initialTest?.end_at ?? "",
    negativeMarking: initialTest?.negative_marking ?? false,
  });

  const totalMarks = selectedQuestions.reduce(
    (total, question) => total + question.marks,
    0,
  );
  const totalQuestionPages = Math.max(1, Math.ceil(questionTotalCount / 20));
  const allVisibleQuestionsSelected =
    searchResults.length > 0 &&
    searchResults.every((question) =>
      selectedQuestions.some((selected) => selected.id === question.id),
    );

  function openPreview() {
    const form = formRef.current;
    if (!form) return;
    const formData = new FormData(form);
    setPreviewValues({
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      category: String(formData.get("category") ?? ""),
      testType: String(formData.get("test_type") ?? "instant"),
      duration: String(formData.get("duration_minutes") ?? ""),
      passingPercentage: String(formData.get("passing_percentage") ?? ""),
      instructions: String(formData.get("instructions") ?? ""),
      startAt: String(formData.get("start_at") ?? ""),
      endAt: String(formData.get("end_at") ?? ""),
      negativeMarking: formData.get("negative_marking") === "on",
    });
    setShowPreview(true);
  }

  const runQuestionSearch = useCallback(async (page = 1) => {
    const requestId = ++searchRequestId.current;
    setSearchPending(true);
    setSearchError("");
    setSearchResults([]);
    setQuestionTotalCount(0);
    if (
      questionMarksMin &&
      questionMarksMax &&
      Number(questionMarksMin) > Number(questionMarksMax)
    ) {
      setSearchError("Maximum marks must be at least the minimum marks.");
      setHasSearched(true);
      setSearchPending(false);
      return;
    }
    try {
      const result = await searchTestQuestions({
        search: questionSearch,
        category: questionCategory,
        difficulty: questionDifficulty,
        marksMin: questionMarksMin,
        marksMax: questionMarksMax,
        page,
      });
      if (requestId !== searchRequestId.current) return;
      if (!result.success) {
        setSearchError(result.message);
        setHasSearched(true);
        return;
      }
      setSearchResults(result.questions);
      setQuestionTotalCount(result.totalCount);
      setQuestionPage(page);
      setHasSearched(true);
    } catch {
      if (requestId === searchRequestId.current) {
        setSearchError("Questions could not be searched. Please try again.");
        setHasSearched(true);
      }
    } finally {
      if (requestId === searchRequestId.current) setSearchPending(false);
    }
  }, [
    questionCategory,
    questionDifficulty,
    questionMarksMax,
    questionMarksMin,
    questionSearch,
  ]);

  useEffect(() => {
    searchTimer.current = setTimeout(() => {
      void runQuestionSearch(1);
    }, 350);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [runQuestionSearch, searchRevision]);

  function updateQuestionFilters(update: () => void) {
    searchRequestId.current += 1;
    setSearchError("");
    setSearchResults([]);
    setQuestionTotalCount(0);
    setSearchPending(true);
    setQuestionPage(1);
    setSearchRevision((revision) => revision + 1);
    update();
  }

  function searchImmediately() {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    void runQuestionSearch(1);
  }

  function addQuestion(question: QuestionSearchResult) {
    if (
      selectedQuestions.length >= 500 &&
      !selectedQuestions.some((selected) => selected.id === question.id)
    ) {
      setSelectionError("A test can contain at most 500 questions.");
      return;
    }
    setSelectionError("");
    setSelectedQuestions((current) => {
      if (current.some((selected) => selected.id === question.id)) {
        return current;
      }
      return [
        ...current,
        {
          ...question,
          question_order: current.length + 1,
          marks: question.marks,
        },
      ];
    });
  }

  function toggleSelectAllOnPage() {
    const visibleIds = new Set(searchResults.map((question) => question.id));
    const allVisibleSelected =
      searchResults.length > 0 &&
      searchResults.every((question) =>
        selectedQuestions.some((selected) => selected.id === question.id),
      );

      if (
        !allVisibleSelected &&
        selectedQuestions.length +
          searchResults.filter(
            (question) =>
              !selectedQuestions.some((selected) => selected.id === question.id),
          ).length >
          500
      ) {
        setSelectionError("A test can contain at most 500 questions.");
        return;
      }
      setSelectionError("");
    setSelectedQuestions((current) => {
      const next = allVisibleSelected
        ? current.filter((question) => !visibleIds.has(question.id))
        : [
            ...current,
            ...searchResults.filter(
              (question) =>
                !current.some((selected) => selected.id === question.id),
            ),
          ];
      return next.map((question, index) => ({
        ...question,
        question_order: index + 1,
      }));
    });
  }

  function removeQuestion(questionId: string) {
    setSelectionError("");
    setSelectedQuestions((current) =>
      current
        .filter((question) => question.id !== questionId)
        .map((question, index) => ({ ...question, question_order: index + 1 })),
    );
  }

  function moveQuestion(index: number, offset: -1 | 1) {
    setSelectedQuestions((current) => {
      const target = index + offset;
      if (target < 0 || target >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[target]] = [
        reordered[target],
        reordered[index],
      ];
      return reordered.map((question, order) => ({
        ...question,
        question_order: order + 1,
      }));
    });
  }

  function toggleCollege(collegeId: string) {
    setSelectedCollegeIds((current) =>
      current.includes(collegeId)
        ? current.filter((id) => id !== collegeId)
        : [...current, collegeId],
    );
  }

  return (
    <>
      <form ref={formRef} action={formAction} className="space-y-6">
        <input type="hidden" name="id" value={initialTest?.id ?? ""} />
        <input
          type="hidden"
          name="start_at"
          value={utcDateTimeToIso(startAtInput)}
        />
        <input
          type="hidden"
          name="end_at"
          value={utcDateTimeToIso(endAtInput)}
        />
        <input
          type="hidden"
          name="audience"
          value={allColleges ? "all" : "selected"}
        />
        <input
          type="hidden"
          name="collegeIds"
          value={JSON.stringify(allColleges ? [] : selectedCollegeIds)}
        />
        <input
          type="hidden"
          name="questions"
          value={JSON.stringify(
            selectedQuestions.map((question, index) => ({
              question_id: question.id,
              question_order: index + 1,
              marks: question.marks,
            })),
          )}
        />

        {locked && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            This test has attempt history. Its configuration is locked; duplicate it to create a new editable draft.
          </div>
        )}

        <fieldset disabled={locked || pending} className="space-y-6">
        {state.message && (
          <div
            role={state.status === "error" ? "alert" : "status"}
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {state.message}
          </div>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6">
          <div className="mb-5">
            <h2 className="font-bold text-[#0A1F44]">Test details</h2>
            <p className="mt-1 text-sm text-slate-500">
              Configure the title, schedule and scoring rules.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
              Test title <span className="text-red-500">*</span>
              <input
                name="title"
                required
                minLength={3}
                maxLength={200}
                defaultValue={initialTest?.title ?? ""}
                className={fieldClassName()}
                placeholder="e.g. Engineering Aptitude Assessment"
              />
              {state.fieldErrors?.title?.[0] && (
                <span className="mt-1 block text-xs font-normal text-red-600">
                  {state.fieldErrors.title[0]}
                </span>
              )}
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Test category
              <input
                name="category"
                maxLength={120}
                defaultValue={initialTest?.category ?? ""}
                className={fieldClassName()}
                placeholder="e.g. Technical aptitude"
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Test type <span className="text-red-500">*</span>
              <select
                name="test_type"
                defaultValue={initialTest?.test_type ?? "instant"}
                className={fieldClassName()}
              >
                <option value="instant">Instant</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
              Description
              <textarea
                name="description"
                rows={3}
                maxLength={5000}
                defaultValue={initialTest?.description ?? ""}
                className={`${fieldClassName()} resize-y`}
                placeholder="Describe the assessment for administrators and students."
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Duration (minutes) <span className="text-red-500">*</span>
              <input
                name="duration_minutes"
                type="number"
                required
                min={1}
                max={10080}
                step={1}
                defaultValue={initialTest?.duration_minutes ?? 60}
                className={fieldClassName()}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Passing percentage <span className="text-red-500">*</span>
              <input
                name="passing_percentage"
                type="number"
                required
                min={0}
                max={100}
                step={0.01}
                defaultValue={initialTest?.passing_percentage ?? 40}
                className={fieldClassName()}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Maximum attempts
              <input
                name="max_attempts"
                type="number"
                required
                min={1}
                max={10}
                step={1}
                defaultValue={initialTest?.max_attempts ?? 1}
                className={fieldClassName()}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Status
              <select
                name="status"
                defaultValue={initialTest?.status ?? "draft"}
                className={fieldClassName()}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="completed">Completed</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Starts at (UTC)
              <input
                type="datetime-local"
                value={startAtInput}
                onChange={(event) => setStartAtInput(event.target.value)}
                className={fieldClassName()}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Ends at (UTC)
              <input
                type="datetime-local"
                value={endAtInput}
                onChange={(event) => setEndAtInput(event.target.value)}
                className={fieldClassName()}
              />
              {state.fieldErrors?.end_at?.[0] && (
                <span className="mt-1 block text-xs font-normal text-red-600">
                  {state.fieldErrors.end_at[0]}
                </span>
              )}
            </label>

            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
              Instructions
              <textarea
                name="instructions"
                rows={4}
                maxLength={5000}
                defaultValue={initialTest?.instructions ?? ""}
                className={`${fieldClassName()} resize-y`}
                placeholder="Provide instructions shown before a student starts."
              />
            </label>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
              <input
                type="checkbox"
                name="negative_marking"
                defaultChecked={initialTest?.negative_marking ?? false}
                className="mt-0.5 size-4 accent-[#3B82F6]"
              />
              <span>
                <span className="block font-semibold">Negative marking</span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Apply each question&apos;s negative mark value.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
              <input
                type="checkbox"
                name="random_question_order"
                defaultChecked={initialTest?.random_question_order ?? false}
                className="mt-0.5 size-4 accent-[#3B82F6]"
              />
              <span>
                <span className="block font-semibold">Randomize questions</span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  The selected question sequence is shuffled per attempt.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
              <input
                type="checkbox"
                name="random_option_order"
                defaultChecked={initialTest?.random_option_order ?? false}
                className="mt-0.5 size-4 accent-[#3B82F6]"
              />
              <span>
                <span className="block font-semibold">Randomize options</span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Existing test configuration supports shuffled answer options.
                </span>
              </span>
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#0A1F44]">Question selection</h2>
              <p className="mt-1 text-sm text-slate-500">
                Find active Question Bank items, then select and arrange the questions for this test.
              </p>
            </div>
            <div className="rounded-xl bg-blue-50 px-4 py-2 text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Test total
              </p>
              <p className="text-lg font-bold text-[#0A1F44]">
                {totalMarks.toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })}{" "}
                marks
              </p>
              <p className="text-xs text-slate-500">
                {selectedQuestions.length} questions
              </p>
            </div>
          </div>

          {state.fieldErrors?.questions?.[0] && (
            <p role="alert" className="mb-3 text-sm text-red-600">
              {state.fieldErrors.questions[0]}
            </p>
          )}

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0A1F44]">
                    Question bank
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Search, filter and select questions. Selection is kept when filters change.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleSelectAllOnPage}
                  disabled={searchPending || !searchResults.length}
                  className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {allVisibleQuestionsSelected
                    ? "Deselect this page"
                    : "Select all on this page"}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="relative block sm:col-span-2">
                  <span className="sr-only">Search question text, category or ID</span>
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={questionSearch}
                    maxLength={120}
                    onChange={(event) =>
                      updateQuestionFilters(() =>
                        setQuestionSearch(event.target.value),
                      )
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        searchImmediately();
                      }
                    }}
                    placeholder="Search question, category or paste a question ID"
                    className={`${fieldClassName()} mt-0 pl-9`}
                  />
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Category
                  <select
                    value={questionCategory}
                    onChange={(event) =>
                      updateQuestionFilters(() =>
                        setQuestionCategory(event.target.value),
                      )
                    }
                    className={`${fieldClassName()} mt-1 bg-white`}
                  >
                    <option value="">All categories</option>
                    {questionCategories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Difficulty
                  <select
                    value={questionDifficulty}
                    onChange={(event) =>
                      updateQuestionFilters(() =>
                        setQuestionDifficulty(event.target.value),
                      )
                    }
                    className={`${fieldClassName()} mt-1 bg-white capitalize`}
                  >
                    <option value="">All difficulties</option>
                    {questionDifficulties.map((difficulty) => (
                      <option key={difficulty} value={difficulty}>
                        {difficulty}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Minimum marks
                  <input
                    type="number"
                    min={0.01}
                    max={99999.99}
                    step={0.01}
                    value={questionMarksMin}
                    onChange={(event) =>
                      updateQuestionFilters(() =>
                        setQuestionMarksMin(event.target.value),
                      )
                    }
                    className={`${fieldClassName()} mt-1 bg-white`}
                    placeholder="Any"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Maximum marks
                  <input
                    type="number"
                    min={0.01}
                    max={99999.99}
                    step={0.01}
                    value={questionMarksMax}
                    onChange={(event) =>
                      updateQuestionFilters(() =>
                        setQuestionMarksMax(event.target.value),
                      )
                    }
                    className={`${fieldClassName()} mt-1 bg-white`}
                    placeholder="Any"
                  />
                </label>
                <div className="flex items-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    disabled={searchPending}
                    onClick={searchImmediately}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70] disabled:opacity-60"
                  >
                    {searchPending ? (
                      <LoaderCircle size={16} className="animate-spin" />
                    ) : (
                      <Search size={16} />
                    )}
                    {searchPending ? "Searching..." : "Search now"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateQuestionFilters(() => {
                        setQuestionSearch("");
                        setQuestionCategory("");
                        setQuestionDifficulty("");
                        setQuestionMarksMin("");
                        setQuestionMarksMax("");
                      });
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Clear filters
                  </button>
                </div>
              </div>

              {searchError && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {searchError}
                </p>
              )}

              <div
                aria-live="polite"
                className="mt-3 min-h-16 overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {searchPending ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-slate-500">
                    <LoaderCircle
                      size={17}
                      className="animate-spin text-[#3B82F6]"
                    />
                    Searching the question bank...
                  </div>
                ) : searchResults.length ? (
                  <ul className="divide-y divide-slate-100">
                    {searchResults.map((question) => {
                      const alreadySelected = selectedQuestions.some(
                        (selected) => selected.id === question.id,
                      );
                      return (
                        <li key={question.id} className="p-3 sm:p-4">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={alreadySelected}
                              onChange={() =>
                                alreadySelected
                                  ? removeQuestion(question.id)
                                  : addQuestion(question)
                              }
                              aria-label={`Select question ${question.id}`}
                              className="mt-1 size-4 shrink-0 accent-[#3B82F6]"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold leading-5 text-slate-800">
                                {question.question_text}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {question.category} · {question.difficulty} ·{" "}
                                {question.marks} default marks
                              </p>
                              <p className="mt-1 break-all font-mono text-[10px] text-slate-400">
                                ID: {question.id}
                              </p>
                              {!!question.options?.length && (
                                <ul className="mt-2 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
                                  {question.options.map((option, index) => (
                                    <li
                                      key={`${question.id}-${index}`}
                                      className="truncate rounded-md bg-slate-50 px-2 py-1"
                                      title={option}
                                    >
                                      <span className="mr-1 font-semibold text-slate-400">
                                        {String.fromCharCode(65 + index)}.
                                      </span>
                                      {option}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                                alreadySelected
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {alreadySelected ? "Selected" : "Add"}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : searchError ? (
                  <p className="px-4 py-8 text-center text-sm text-red-700">
                    Search failed. Retry or adjust the filters.
                  </p>
                ) : hasSearched ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    No active questions match these filters.
                  </p>
                ) : (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    Search the active Question Bank to begin.
                  </p>
                )}
              </div>

              {questionTotalCount > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {questionTotalCount} matching questions · Page {questionPage} of{" "}
                    {totalQuestionPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={questionPage <= 1 || searchPending}
                      onClick={() => void runQuestionSearch(questionPage - 1)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={
                        questionPage >= totalQuestionPages || searchPending
                      }
                      onClick={() => void runQuestionSearch(questionPage + 1)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>

            <aside className="min-w-0 rounded-xl border border-blue-100 bg-blue-50/40 p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0A1F44]">
                    Selected questions
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Reorder questions and adjust test-specific marks.
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-[#0A1F44]">
                    {selectedQuestions.length} selected
                  </p>
                  <p className="text-xs font-semibold text-blue-700">
                    {totalMarks.toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })}{" "}
                    total marks
                  </p>
                </div>
              </div>
              {selectionError && (
                <p
                  role="alert"
                  className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  {selectionError}
                </p>
              )}

              {selectedQuestions.length ? (
                <ol className="max-h-[44rem] space-y-2 overflow-y-auto pr-1">
                  {selectedQuestions.map((question, index) => (
                    <li
                      key={question.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-sm font-bold text-blue-700">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold text-slate-800">
                          {question.question_text}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {question.category} · {question.difficulty}
                          {question.is_active === false
                            ? " · inactive in bank"
                            : ""}
                        </p>
                      </div>
                      <label className="flex shrink-0 items-center gap-2 text-xs font-semibold text-slate-600">
                        Marks
                        <input
                          type="number"
                          min={0.01}
                          max={99999.99}
                          step={0.01}
                          value={question.marks}
                          onChange={(event) => {
                            const value =
                              event.target.value === ""
                                ? 0
                                : Number(event.target.value);
                            setSelectedQuestions((current) =>
                              current.map((item) =>
                                item.id === question.id
                                  ? { ...item, marks: value }
                                  : item,
                              ),
                            );
                          }}
                          className="w-24 rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-normal outline-none focus:border-[#3B82F6]"
                        />
                      </label>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Move question ${index + 1} up`}
                          disabled={index === 0}
                          onClick={() => moveQuestion(index, -1)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move question ${index + 1} down`}
                          disabled={index === selectedQuestions.length - 1}
                          onClick={() => moveQuestion(index, 1)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove question ${index + 1}`}
                          onClick={() => removeQuestion(question.id)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="rounded-xl border border-dashed border-blue-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
                  No questions selected yet. Choose questions from the bank; drafts can be saved before selection is complete.
                </p>
              )}
            </aside>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6">
          <div className="mb-5">
            <h2 className="font-bold text-[#0A1F44]">College eligibility</h2>
            <p className="mt-1 text-sm text-slate-500">
              Students must still verify a valid access code from an eligible college to start.
            </p>
          </div>
          <div className="space-y-3">
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm">
              <input
                type="radio"
                name="audience_choice"
                checked={allColleges}
                onChange={() => {
                  setAllColleges(true);
                  setSelectedCollegeIds([]);
                }}
                className="mt-0.5 size-4 accent-[#3B82F6]"
              />
              <span>
                <span className="block font-semibold text-slate-800">
                  All active colleges
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Any active college access code can be used.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm">
              <input
                type="radio"
                name="audience_choice"
                checked={!allColleges}
                onChange={() => setAllColleges(false)}
                className="mt-0.5 size-4 accent-[#3B82F6]"
              />
              <span>
                <span className="block font-semibold text-slate-800">
                  Selected colleges
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Only listed colleges can start this test with their own access code.
                </span>
              </span>
            </label>
          </div>

          {!allColleges && (
            <div className="mt-4 rounded-xl border border-slate-200">
              {colleges.length ? (
                <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                  {colleges.map((college) => (
                    <li key={college.id}>
                      <label
                        className={`flex items-center gap-3 px-4 py-3 text-sm ${
                          college.is_active ? "" : "bg-slate-50 text-slate-400"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedCollegeIds.includes(college.id)}
                          disabled={!college.is_active && !selectedCollegeIds.includes(college.id)}
                          onChange={() => toggleCollege(college.id)}
                          className="size-4 accent-[#3B82F6]"
                        />
                        <Building2 size={16} className="shrink-0 text-slate-400" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{college.name}</span>
                          <span className="text-xs text-slate-500">
                            {college.code}
                            {!college.is_active ? " · inactive" : ""}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-4 text-sm text-slate-500">
                  No colleges are available. Add and activate a college before assigning a test.
                </p>
              )}
              {state.fieldErrors?.college_ids?.[0] && (
                <p role="alert" className="border-t border-slate-100 p-3 text-xs text-red-600">
                  {state.fieldErrors.college_ids[0]}
                </p>
              )}
            </div>
          )}
        </section>

        <div className="sticky bottom-3 z-10 flex flex-wrap justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:p-4">
          <Link
            href="/admin/tests"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={openPreview}
              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
            >
              <Eye size={16} /> Preview
            </button>
            <button
              type="submit"
              disabled={pending || locked}
              className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending && <LoaderCircle size={16} className="animate-spin" />}
              {pending
                ? "Saving..."
                : initialTest
                  ? "Save test"
                  : "Create test"}
            </button>
          </div>
        </div>
        </fieldset>
      </form>

      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-3 sm:p-6">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="test-preview-title"
            className="my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]"
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4 sm:px-7">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
                  Test preview
                </p>
                <h2
                  id="test-preview-title"
                  className="mt-1 text-xl font-bold text-[#0A1F44]"
                >
                  {previewValues.title || "New assessment"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                aria-label="Close test preview"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-5 p-5 sm:p-7">
              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {previewValues.description || "Test description will appear here."}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <PreviewMetric
                  icon={Clock3}
                  label="Duration"
                  value={`${previewValues.duration || "60"} minutes`}
                />
                <PreviewMetric
                  icon={ClipboardCheck}
                  label="Questions"
                  value={`${selectedQuestions.length}`}
                />
                <PreviewMetric
                  icon={ClipboardCheck}
                  label="Total marks"
                  value={`${totalMarks.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}`}
                />
                <PreviewMetric
                  icon={CalendarClock}
                  label="Pass mark"
                  value={`${previewValues.passingPercentage || "40"}%`}
                />
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-[#0A1F44]">
                  Selected questions
                </h3>
                {selectedQuestions.length ? (
                  <ol className="mt-3 space-y-2">
                    {selectedQuestions.map((question, index) => (
                      <li
                        key={question.id}
                        className="flex gap-3 rounded-lg bg-slate-50 p-3 text-sm"
                      >
                        <span className="font-bold text-blue-700">
                          {index + 1}.
                        </span>
                        <span className="flex-1 text-slate-700">
                          {question.question_text}
                        </span>
                        <span className="shrink-0 font-semibold text-slate-600">
                          {question.marks} marks
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    No questions have been selected.
                  </p>
                )}
              </div>
              {previewValues.instructions && (
                <div className="rounded-xl bg-blue-50 p-4">
                  <h3 className="text-sm font-semibold text-[#0A1F44]">
                    Instructions
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                    {previewValues.instructions}
                  </p>
                </div>
              )}
              <p className="text-xs text-slate-500">
                {previewValues.testType === "scheduled" ? "Scheduled" : "Instant"}
                {previewValues.category ? ` · ${previewValues.category}` : ""}
                {previewValues.startAt
                  ? ` · Starts ${formatUtcDate(previewValues.startAt)}`
                  : ""}
                {previewValues.endAt
                  ? ` · Ends ${formatUtcDate(previewValues.endAt)}`
                  : ""}
              </p>
              <p className="text-xs text-slate-500">
                {allColleges
                  ? "Available to students from all active colleges with a valid access code."
                  : `${selectedCollegeIds.length} selected colleges`}
                {previewValues.negativeMarking ? " · Negative marking enabled" : ""}
              </p>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function PreviewMetric({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <span className="flex items-center gap-2 text-xs text-slate-500">
        <Icon size={15} className="text-blue-600" />
        {label}
      </span>
      <span className="mt-1 block text-sm font-bold text-[#0A1F44]">{value}</span>
    </div>
  );
}
