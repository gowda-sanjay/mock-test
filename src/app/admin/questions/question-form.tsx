"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { LoaderCircle, Plus, Trash2, X } from "lucide-react";
import {
  questionCategories,
  questionDifficulties,
} from "@/lib/validations/questions";
import {
  saveQuestionAction,
  type QuestionActionResult,
} from "./actions";
import type { QuestionListItem } from "./question-manager";

type OptionDraft = {
  text: string;
  isCorrect: boolean;
};

export function QuestionForm({
  question,
  onClose,
  onSaved,
}: {
  question: QuestionListItem | null;
  onClose: () => void;
  onSaved: (result: QuestionActionResult, keepOpen?: boolean) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [options, setOptions] = useState<OptionDraft[]>(
    question
      ? [...question.options]
          .sort((left, right) => left.option_order - right.option_order)
          .map((option) => ({
            text: option.option_text,
            isCorrect: option.is_correct,
          }))
      : Array.from({ length: 4 }, () => ({ text: "", isCorrect: false })),
  );
  const [result, setResult] = useState<QuestionActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    const submitIntent = (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
      "value",
    );
    const shouldAddAnother = !question && submitIntent === "add-another";
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      let nextResult: QuestionActionResult;
      try {
        nextResult = await saveQuestionAction(formData);
      } catch {
        setResult({
          success: false,
          message: "The question could not be saved. Check your connection and try again.",
        });
        return;
      }

      if (nextResult.success && shouldAddAnother) {
        formRef.current?.reset();
        setOptions(
          Array.from({ length: 4 }, () => ({ text: "", isCorrect: false })),
        );
        const addAnotherResult = {
          ...nextResult,
          message: "Question saved. You can add another question.",
        };
        setResult(addAnotherResult);
        onSaved(addAnotherResult, true);
        return;
      }

      setResult(nextResult);
      if (nextResult.success) onSaved(nextResult);
    });
  }

  const fieldError = (field: string) => result?.fieldErrors?.[field]?.[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-3 sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-form-title"
        className="my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
              Question bank
            </p>
            <h2
              id="question-form-title"
              className="mt-1 text-xl font-bold text-[#0A1F44]"
            >
              {question ? "Edit question" : "Add question"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            aria-label="Close question form"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
          >
            <X size={19} />
          </button>
        </div>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-5 p-5 sm:p-7"
        >
          <input type="hidden" name="id" value={question?.id ?? ""} />

          {result && (
            <div
              role={result.success ? "status" : "alert"}
              className={`rounded-lg border px-4 py-3 text-sm ${
                result.success
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {result.message}
            </div>
          )}

          <label className="block text-sm font-semibold text-slate-700">
            Question text
            <textarea
              name="questionText"
              rows={4}
              required
              maxLength={5000}
              defaultValue={question?.question_text ?? ""}
              disabled={pending}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
            />
            {fieldError("question_text") && (
              <span className="mt-1 block text-xs font-normal text-red-600">
                {fieldError("question_text")}
              </span>
            )}
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-700">
              Category
              <select
                name="category"
                required
                defaultValue={question?.category ?? ""}
                disabled={pending}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              >
                <option value="" disabled>
                  Choose a category
                </option>
                {questionCategories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              {fieldError("category") && (
                <span className="mt-1 block text-xs font-normal text-red-600">
                  {fieldError("category")}
                </span>
              )}
            </label>

            <label className="block text-sm font-semibold text-slate-700">
              Difficulty
              <select
                name="difficulty"
                required
                defaultValue={question?.difficulty ?? "medium"}
                disabled={pending}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal capitalize outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              >
                {questionDifficulties.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>
                    {difficulty}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-slate-700">
              Marks
              <input
                name="marks"
                type="number"
                min="0.01"
                max="99999.99"
                step="0.01"
                required
                defaultValue={question?.marks ?? 1}
                disabled={pending}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              />
              {fieldError("marks") && (
                <span className="mt-1 block text-xs font-normal text-red-600">
                  {fieldError("marks")}
                </span>
              )}
            </label>

            <label className="block text-sm font-semibold text-slate-700">
              Negative marks
              <input
                name="negativeMarks"
                type="number"
                min="0"
                max="99999.99"
                step="0.01"
                required
                defaultValue={question?.negative_marks ?? 0}
                disabled={pending}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              />
              {fieldError("negative_marks") && (
                <span className="mt-1 block text-xs font-normal text-red-600">
                  {fieldError("negative_marks")}
                </span>
              )}
            </label>
          </div>

          <label className="block text-sm font-semibold text-slate-700">
            Explanation <span className="font-normal text-slate-400">(optional)</span>
            <textarea
              name="explanation"
              rows={3}
              maxLength={5000}
              defaultValue={question?.explanation ?? ""}
              disabled={pending}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
            />
          </label>

          <fieldset>
            <legend className="text-sm font-semibold text-slate-700">
              Answer options
            </legend>
            <p className="mt-1 text-xs text-slate-500">
              Add at least four options, then select exactly one correct answer.
            </p>
            <div className="mt-3 space-y-2">
              {options.map((option, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 sm:gap-3 sm:p-3"
                >
                  <label className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="shrink-0 text-xs font-semibold text-slate-400">
                      {index + 1}.
                    </span>
                    <input
                      name="optionText"
                      type="text"
                      value={option.text}
                      onChange={(event) =>
                        setOptions((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, text: event.target.value }
                              : item,
                          ),
                        )
                      }
                      required
                      maxLength={2000}
                      disabled={pending}
                      aria-label={`Option ${index + 1} text`}
                      placeholder={`Enter option ${index + 1}`}
                      className="min-w-0 flex-1 rounded-md border border-slate-200 px-2.5 py-2 text-sm font-normal outline-none focus:border-[#3B82F6] disabled:bg-slate-50"
                    />
                  </label>
                  <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                    <input
                      type="radio"
                      name="correctOption"
                      value={index + 1}
                      required
                      checked={option.isCorrect}
                      onChange={() =>
                        setOptions((current) =>
                          current.map((item, itemIndex) => ({
                            ...item,
                            isCorrect: itemIndex === index,
                          })),
                        )
                      }
                      disabled={pending}
                      aria-label={`Mark option ${index + 1} correct`}
                      className="size-4 accent-[#3B82F6]"
                    />
                    Correct
                  </label>
                  {options.length > 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        setOptions((current) =>
                          current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                      disabled={pending}
                      aria-label={`Remove option ${index + 1}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {fieldError("options") && (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {fieldError("options")}
              </p>
            )}
            <button
              type="button"
              onClick={() =>
                setOptions((current) =>
                  [...current, { text: "", isCorrect: false }],
                )
              }
              disabled={pending}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Plus size={15} /> Add option
            </button>
          </fieldset>

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              name="isActive"
              type="checkbox"
              defaultChecked={question?.is_active ?? true}
              disabled={pending}
              className="size-4 accent-[#3B82F6]"
            />
            Active and available for tests
          </label>

          <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              disabled={pending}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              value="save"
              disabled={pending}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending && <LoaderCircle className="animate-spin" size={16} />}
              {pending
                ? "Saving..."
                : question
                  ? "Save changes"
                  : "Save question"}
            </button>
            {!question && (
              <button
                type="submit"
                value="add-another"
                disabled={pending}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-[#2563eb] transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? "Saving..." : "Save & Add Another"}
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
