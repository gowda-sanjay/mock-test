"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { z } from "zod";
import {
  importQuestionSchema,
} from "@/lib/validations/questions";

const previewResponseSchema = z.object({
  questions: z.array(importQuestionSchema).max(500),
  totalRows: z.number().int().nonnegative(),
  rows: z.array(
    z.object({
      rowNumber: z.number().int(),
      question: importQuestionSchema,
    }),
  ),
  errors: z.array(
    z.object({
      rowNumber: z.number().int(),
      messages: z.array(z.string()),
    }),
  ),
});

const messageResponseSchema = z.object({
  message: z.string().optional(),
});

const importResultSchema = z.object({
  importedCount: z.number().int().min(1).max(500),
  message: z.string(),
});

type PreviewResponse = z.infer<typeof previewResponseSchema>;
type NoticeType = "success" | "warning" | "error";

export function QuestionExcelTools() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState<NoticeType>("success");
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function previewImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || previewing || saving) return;

    setPreviewing(true);
    setPreview(null);
    setNotice("");
    setNoticeType("success");

    try {
      const formData = new FormData();
      formData.set("file", file);
      const response = await fetch("/api/admin/questions/import/preview", {
        method: "POST",
        body: formData,
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const parsedMessage = messageResponseSchema.safeParse(payload);
        setNoticeType("error");
        setNotice(
          parsedMessage.success && parsedMessage.data.message
            ? parsedMessage.data.message
            : "The workbook could not be previewed.",
        );
        return;
      }

      const parsedPreview = previewResponseSchema.safeParse(payload);
      if (!parsedPreview.success) {
        setNoticeType("error");
        setNotice("The workbook preview response was invalid. Please retry.");
        return;
      }

      setPreview(parsedPreview.data);
      setNotice(
        parsedPreview.data.errors.length
          ? `${parsedPreview.data.questions.length} valid of ${parsedPreview.data.totalRows} rows. Invalid rows will be skipped.`
          : `${parsedPreview.data.questions.length} questions are ready to review.`,
      );
      setNoticeType(
        parsedPreview.data.errors.length ? "warning" : "success",
      );
    } catch {
      setNoticeType("error");
      setNotice("The workbook could not be previewed. Check your connection and retry.");
    } finally {
      setPreviewing(false);
    }
  }

  async function commitImport() {
    if (
      !preview ||
      preview.totalRows < 50 ||
      preview.totalRows > 500 ||
      preview.questions.length === 0 ||
      saving ||
      previewing
    ) {
      return;
    }

    setSaving(true);
    setNoticeType("success");
    setNotice("");
    try {
      const response = await fetch("/api/admin/questions/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questions: preview.questions,
          totalRows: preview.totalRows,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const parsedMessage = messageResponseSchema.safeParse(payload);
        setNoticeType("error");
        setNotice(
          parsedMessage.success && parsedMessage.data.message
            ? parsedMessage.data.message
            : "Questions could not be saved. Check your connection and retry.",
        );
        return;
      }

      const parsedResult = importResultSchema.safeParse(payload);
      if (!parsedResult.success) {
        setNoticeType("error");
        setNotice("The import completed with an invalid response. Refresh the page to verify the question bank.");
        return;
      }

      const skippedCount = preview.totalRows - parsedResult.data.importedCount;
      setNoticeType(skippedCount ? "warning" : "success");
      setNotice(
        `${parsedResult.data.importedCount} questions imported; ${skippedCount} invalid or duplicate rows skipped.`,
      );
      setFile(null);
      setPreview(null);
      if (fileInput.current) fileInput.current.value = "";
      router.refresh();
    } catch {
      setNoticeType("error");
      setNotice("Questions could not be saved. Check your connection and retry.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,.025)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-cyan-50 text-cyan-700">
            <FileSpreadsheet size={19} />
          </span>
          <div>
            <h2 className="font-bold text-[#0A1F44]">Import from Excel</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
              Import 50-500 questions per workbook. Preview validation results
              and import valid rows while skipping invalid ones.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/admin/questions/template"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download size={15} /> Download template
          </a>
          <a
            href="/api/admin/questions/export"
            className="inline-flex items-center gap-2 rounded-lg border border-[#3B82F6] px-3 py-2 text-xs font-semibold text-[#2563eb] hover:bg-blue-50"
          >
            <Download size={15} /> Export questions
          </a>
        </div>
      </div>

      <form
        onSubmit={previewImport}
        className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-end"
      >
        <label className="block flex-1 text-sm font-semibold text-slate-700">
          Import workbook (.xlsx)
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setPreview(null);
              setNotice("");
              setNoticeType("success");
            }}
            disabled={previewing || saving}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700"
          />
          <span className="mt-1 block text-xs font-normal text-slate-400">
            Maximum workbook size: 10 MB.
          </span>
        </label>
        <button
          type="submit"
          disabled={!file || previewing || saving}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {previewing ? (
            <LoaderCircle className="animate-spin" size={16} />
          ) : (
            <Upload size={16} />
          )}
          {previewing ? "Validating..." : "Preview import"}
        </button>
      </form>

      {notice && (
        <p
          role={noticeType === "error" ? "alert" : "status"}
          className={`mt-4 rounded-lg border px-3 py-2.5 text-sm ${
            noticeType === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : noticeType === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice}
        </p>
      )}

      {preview && (
        <div className="mt-5 space-y-4">
          <p className="text-xs font-medium text-slate-600">
            Rows detected: {preview.totalRows} · Valid: {preview.questions.length} ·
            Skipped if imported: {Math.max(0, preview.totalRows - preview.questions.length)}
          </p>
          {preview.errors.length > 0 && (
            <div
              role="alert"
              className="max-h-48 overflow-y-auto rounded-xl border border-red-200 bg-red-50 p-4"
            >
              <h3 className="text-sm font-bold text-red-900">
                Row validation errors
              </h3>
              <ul className="mt-2 space-y-1 text-xs leading-5 text-red-800">
                {preview.errors.map((rowError, index) => (
                  <li key={`${rowError.rowNumber}-${index}`}>
                    <span className="font-semibold">Row {rowError.rowNumber}:</span>{" "}
                    {rowError.messages.join(" ")}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview.rows.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-bold text-[#0A1F44]">
                Valid question preview ({preview.rows.length})
              </h3>
              <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Question</th>
                      <th className="px-3 py-2">Category / difficulty</th>
                      <th className="px-3 py-2">Options</th>
                      <th className="px-3 py-2">Marks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.map(({ rowNumber, question }) => (
                      <tr key={rowNumber}>
                        <td className="px-3 py-2 text-slate-500">{rowNumber}</td>
                        <td className="max-w-xs px-3 py-2 text-slate-800">
                          {question.question_text}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {question.category} · {question.difficulty}
                        </td>
                        <td className="max-w-sm px-3 py-2 text-slate-600">
                          {question.options.map((option, index) => (
                            <span
                              key={`${rowNumber}-${index}`}
                              className={option.is_correct ? "font-bold text-emerald-700" : ""}
                            >
                              {index > 0 ? " · " : ""}
                              {option.option_text}
                              {option.is_correct ? " (correct)" : ""}
                            </span>
                          ))}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {question.marks} / -{question.negative_marks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {preview.errors.length > 0 && preview.totalRows >= 50 && preview.totalRows <= 500 && (
            <p className="text-xs text-amber-800">
              Import valid questions and skip the rows listed above.
            </p>
          )}
          <button
            type="button"
            onClick={commitImport}
            disabled={
              preview.totalRows < 50 ||
              preview.totalRows > 500 ||
              preview.questions.length === 0 ||
              saving ||
              previewing
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <LoaderCircle className="animate-spin" size={16} />}
            {saving
              ? "Importing questions..."
              : `Import ${preview.questions.length} valid questions`}
          </button>
        </div>
      )}
    </section>
  );
}
