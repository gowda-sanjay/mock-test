"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BookOpenCheck,
  Check,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { EmptyState } from "@/components/dashboard/dashboard-ui";
import { questionCategories, questionDifficulties } from "@/lib/validations/questions";
import { deleteQuestionAction, type QuestionActionResult } from "./actions";
import { QuestionExcelTools } from "./excel-tools";
import { QuestionForm } from "./question-form";

export type QuestionListItem = {
  id: string;
  question_text: string;
  category: string;
  difficulty: string;
  marks: number;
  negative_marks: number;
  explanation: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  options: Array<{
    id: string;
    question_id: string;
    option_text: string;
    is_correct: boolean;
    option_order: number;
  }>;
};

function pageHref(
  page: number,
  filters: { search: string; category: string; difficulty: string },
) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.category) params.set("category", filters.category);
  if (filters.difficulty) params.set("difficulty", filters.difficulty);
  params.set("page", String(page));
  return `/admin/questions?${params.toString()}`;
}

function QuestionPreview({
  question,
  onClose,
}: {
  question: QuestionListItem;
  onClose: () => void;
}) {
  const options = [...question.options].sort(
    (left, right) => left.option_order - right.option_order,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-3 sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-preview-title"
        className="my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
              Question preview
            </p>
            <h2
              id="question-preview-title"
              className="mt-1 text-lg font-bold text-[#0A1F44]"
            >
              {question.category} · {question.difficulty}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <div className="space-y-5 p-5 sm:p-7">
          <p className="whitespace-pre-wrap text-base font-semibold leading-7 text-slate-800">
            {question.question_text}
          </p>
          <ol className="space-y-2">
            {options.map((option) => (
              <li
                key={option.id}
                className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${
                  option.is_correct
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 text-slate-700"
                }`}
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-slate-500">
                  {option.option_order}
                </span>
                <span className="flex-1 whitespace-pre-wrap">{option.option_text}</span>
                {option.is_correct && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
                    <Check size={14} /> Correct
                  </span>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
            <span>
              Marks: <strong className="text-slate-800">{question.marks}</strong>
            </span>
            <span>
              Negative marks:{" "}
              <strong className="text-slate-800">{question.negative_marks}</strong>
            </span>
            <span>
              Status:{" "}
              <strong className="text-slate-800">
                {question.is_active ? "Active" : "Inactive"}
              </strong>
            </span>
          </div>
          {question.explanation && (
            <div className="rounded-xl bg-blue-50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#0A1F44]">
                Explanation
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                {question.explanation}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function QuestionManager({
  questions,
  totalCount,
  page,
  totalPages,
  search,
  category,
  difficulty,
}: {
  questions: QuestionListItem[];
  totalCount: number;
  page: number;
  totalPages: number;
  search: string;
  category: string;
  difficulty: string;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [editingQuestion, setEditingQuestion] =
    useState<QuestionListItem | null>(null);
  const [previewQuestion, setPreviewQuestion] =
    useState<QuestionListItem | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<QuestionActionResult | null>(null);

  function openNewQuestion() {
    setEditingQuestion(null);
    setShowForm(true);
  }

  function openEditQuestion(question: QuestionListItem) {
    setEditingQuestion(question);
    setShowForm(true);
  }

  function handleSaved(result: QuestionActionResult, keepOpen = false) {
    setNotice(result);
    if (!keepOpen) setShowForm(false);
    router.refresh();
  }

  async function deleteQuestion(question: QuestionListItem) {
    if (
      !window.confirm(
        `Delete this question?\n\n${question.question_text.slice(0, 180)}`,
      )
    ) {
      return;
    }

    setPendingId(question.id);
    setNotice(null);
    try {
      const result = await deleteQuestionAction(question.id);
      setNotice(result);
      if (result.success) router.refresh();
    } catch {
      setNotice({
        success: false,
        message: "The question could not be deleted. Please try again.",
      });
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(17rem,.7fr)]">
        <QuestionExcelTools />
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6">
          <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#3B82F6]">
            <Plus size={19} />
          </span>
          <h2 className="mt-4 font-bold text-[#0A1F44]">Add Manually</h2>
          <p className="mt-1 flex-1 text-xs leading-5 text-slate-500">
            Create or edit a question with its answer options and scoring details.
          </p>
          <button
            type="button"
            onClick={openNewQuestion}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600"
          >
            <Plus size={17} /> Add manually
          </button>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,.025)]">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="font-bold text-[#0A1F44]">Question directory</h2>
            <p className="mt-1 text-xs text-slate-500">
              {totalCount} {totalCount === 1 ? "question" : "questions"}
              {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
            </p>
          </div>
        </div>

        <form
          method="get"
          action="/admin/questions"
          className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_minmax(180px,.8fr)_minmax(140px,.6fr)_auto_auto] sm:px-6"
        >
          <label className="relative block">
            <span className="sr-only">Search question text</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              name="search"
              defaultValue={search}
              maxLength={120}
              placeholder="Search question text"
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label>
            <span className="sr-only">Filter by category</span>
            <select
              name="category"
              defaultValue={category}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#3B82F6]"
            >
              <option value="">All categories</option>
              {questionCategories.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by difficulty</span>
            <select
              name="difficulty"
              defaultValue={difficulty}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm capitalize outline-none focus:border-[#3B82F6]"
            >
              <option value="">All difficulty</option>
              {questionDifficulties.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70]"
          >
            Apply filters
          </button>
          <Link
            href="/admin/questions"
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Clear
          </Link>
        </form>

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

        {questions.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Question</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Difficulty</th>
                  <th className="px-4 py-3 font-semibold">Options</th>
                  <th className="px-4 py-3 font-semibold">Marks</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {questions.map((question) => (
                  <tr key={question.id} className="align-top hover:bg-slate-50/70">
                    <td className="max-w-md px-5 py-4">
                      <p className="line-clamp-3 font-semibold leading-5 text-[#0A1F44]">
                        {question.question_text}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-slate-600">{question.category}</td>
                    <td className="px-4 py-4">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold capitalize text-blue-700">
                        {question.difficulty}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {question.options.length}
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {question.marks}
                      <span className="text-xs text-slate-400">
                        {" "}
                        / -{question.negative_marks}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          question.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {question.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewQuestion(question)}
                          aria-label="Preview question"
                          title="Preview question"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#3B82F6]"
                        >
                          <Eye size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditQuestion(question)}
                          aria-label="Edit question"
                          title="Edit question"
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#3B82F6]"
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteQuestion(question)}
                          disabled={pendingId === question.id}
                          aria-label="Delete question"
                          title="Delete question"
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title={totalCount ? "No questions match these filters" : "No questions added yet"}
            description={
              totalCount
                ? "Adjust your search, category or difficulty filters."
                : "Add a question or import a validated Excel workbook to build the question bank."
            }
            icon={BookOpenCheck}
          />
        )}

        {totalPages > 1 && (
          <nav
            aria-label="Question pages"
            className="flex items-center justify-between border-t border-slate-100 px-4 py-4 sm:px-6"
          >
            <p className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <Link
                href={pageHref(page - 1, { search, category, difficulty })}
                aria-disabled={page <= 1}
                tabIndex={page <= 1 ? -1 : undefined}
                className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                  page <= 1
                    ? "pointer-events-none border-slate-200 text-slate-300"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                Previous
              </Link>
              <Link
                href={pageHref(page + 1, { search, category, difficulty })}
                aria-disabled={page >= totalPages}
                tabIndex={page >= totalPages ? -1 : undefined}
                className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                  page >= totalPages
                    ? "pointer-events-none border-slate-200 text-slate-300"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                Next
              </Link>
            </div>
          </nav>
        )}
      </section>

      {showForm && (
        <QuestionForm
          key={editingQuestion?.id ?? "new"}
          question={editingQuestion}
          onClose={() => setShowForm(false)}
          onSaved={handleSaved}
        />
      )}
      {previewQuestion && (
        <QuestionPreview
          question={previewQuestion}
          onClose={() => setPreviewQuestion(null)}
        />
      )}
    </div>
  );
}
