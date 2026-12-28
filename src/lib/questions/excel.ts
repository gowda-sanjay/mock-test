import ExcelJS from "exceljs";
import {
  importQuestionSchema,
  questionCategories,
  type ImportedQuestion,
} from "@/lib/validations/questions";

const TEMPLATE_HEADERS = [
  "Category",
  "Difficulty",
  "Question",
  "Option A",
  "Option B",
  "Option C",
  "Option D",
  "Correct Answer",
  "Explanation",
  "Marks",
  "Negative Marks",
  "Active",
];

export type ExcelQuestionRow = {
  question_text: string;
  category: string;
  difficulty: string;
  marks: number;
  negative_marks: number;
  explanation: string | null;
  is_active: boolean;
  options: Array<{
    option_text: string;
    is_correct: boolean;
    option_order: number;
  }>;
};

export type QuestionImportError = {
  rowNumber: number;
  messages: string[];
};

export type QuestionImportPreview = {
  questions: ImportedQuestion[];
  rows: Array<{ rowNumber: number; question: ImportedQuestion }>;
  errors: QuestionImportError[];
  totalRows: number;
};

function styleHeader(worksheet: ExcelJS.Worksheet) {
  const header = worksheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0A1F44" },
  };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 30;
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
}

export async function createQuestionTemplate() {
  const workbook = new ExcelJS.Workbook();
  const questions = workbook.addWorksheet("Questions");
  questions.columns = TEMPLATE_HEADERS.map((header) => ({
    header,
    key: header.toLowerCase().replaceAll(" ", "_"),
    width: header === "Question" ? 44 : header === "Explanation" ? 34 : 20,
  }));
  questions.autoFilter = `A1:${questions.getColumn(TEMPLATE_HEADERS.length).letter}1`;
  styleHeader(questions);

  const instructions = workbook.addWorksheet("Instructions");
  instructions.addRows([
    ["SynSphere-SynKode Question Import"],
    ["Fill one question per row on the Questions sheet. Do not edit the header row."],
    ["Use one of the exact categories listed below."],
    [questionCategories.join(" | ")],
    ["Difficulty must be Easy, Medium, or Hard."],
    ["Provide 50-500 question rows with all four options."],
    ["Correct Answer accepts A, B, C, D, or the exact text of an option."],
    ["Marks must be greater than zero. Negative Marks is optional and defaults to zero."],
    ["Leave Explanation blank when not needed. Active is optional and defaults to TRUE."],
  ]);
  instructions.getColumn(1).width = 110;
  instructions.getColumn(1).alignment = { wrapText: true, vertical: "top" };
  instructions.getRow(1).font = { bold: true, size: 16, color: { argb: "FF0A1F44" } };
  for (let rowNumber = 2; rowNumber <= instructions.rowCount; rowNumber += 1) {
    instructions.getRow(rowNumber).height = 28;
  }

  return workbook.xlsx.writeBuffer();
}

function cellText(value: ExcelJS.CellValue | undefined) {
  if (value === undefined || value === null) return "";
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value).trim();
  }
  if (value instanceof Date) return value.toISOString();
  if ("formula" in value || "sharedFormula" in value) return "";
  if ("text" in value && typeof value.text === "string") return value.text.trim();
  if ("richText" in value) {
    return value.richText.map((part) => part.text).join("").trim();
  }
  return "";
}

function rowError(rowNumber: number, message: string): QuestionImportError {
  return { rowNumber, messages: [message] };
}

function normalizeHeader(value: string) {
  const normalized = value.trim().replace(/\s+/g, " ").toLowerCase();
  if (normalized === "question text") return "question";
  if (normalized === "correct option") return "correct answer";

  const letterOption = /^option\s+([a-z])$/.exec(normalized);
  if (letterOption) {
    return `option ${letterOption[1]!.charCodeAt(0) - 96}`;
  }
  return normalized;
}

export function normalizeQuestionText(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function correctOptionOrder(
  value: string,
  options: Array<{ order: number; option_text: string }>,
) {
  const answer = value.trim();
  if (!answer) return null;
  if (/^\d+$/.test(answer)) {
    const numeric = Number(answer);
    return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
  }

  const letter = /^(?:option\s*)?([a-z])$/i.exec(answer);
  if (letter) {
    return letter[1]!.toUpperCase().charCodeAt(0) - 64;
  }

  const matches = options.filter(
    (option) => option.option_text.toLowerCase() === answer.toLowerCase(),
  );
  return matches.length === 1 ? matches[0]!.order : null;
}

export async function parseQuestionWorkbook(
  source: ArrayBuffer,
): Promise<QuestionImportPreview> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(source);
  const worksheet = workbook.getWorksheet("Questions") ?? workbook.worksheets[0];

  if (!worksheet) {
    return {
      questions: [],
      rows: [],
      errors: [rowError(1, "The workbook has no worksheet.")],
      totalRows: 0,
    };
  }

  const headerRow = worksheet.getRow(1);
  const headerColumns = new Map<string, number>();
  const optionColumns: Array<{ order: number; column: number }> = [];
  const headerErrors: string[] = [];
  const dataRowNumbers: number[] = [];

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (
      rowNumber > 1 &&
      Array.from({ length: worksheet.columnCount }, (_, index) =>
        cellText(row.getCell(index + 1).value),
      ).some(Boolean)
    ) {
      dataRowNumbers.push(rowNumber);
    }
  });

  headerRow.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
    const rawHeader = cellText(cell.value);
    const header = normalizeHeader(rawHeader);
    if (!header) return;
    if (headerColumns.has(header)) {
      headerErrors.push(`Duplicate column header: ${rawHeader}.`);
      return;
    }
    headerColumns.set(header, columnNumber);
    const optionMatch = /^option\s+(\d+)$/.exec(header);
    if (optionMatch) {
      optionColumns.push({
        order: Number(optionMatch[1]),
        column: columnNumber,
      });
    }
  });

  const requiredHeaders = [
    "category",
    "difficulty",
    "question",
    "marks",
    "correct answer",
    "option 1",
    "option 2",
    "option 3",
    "option 4",
  ];
  for (const header of requiredHeaders) {
    if (!headerColumns.has(header)) {
      headerErrors.push(`Required column "${header}" is missing.`);
    }
  }
  optionColumns.sort((left, right) => left.order - right.order);
  if (
    optionColumns.some(
      (option, index) =>
        option.order < 1 ||
        (index > 0 && optionColumns[index - 1]?.order === option.order),
    )
  ) {
    headerErrors.push("Option N headers must use unique positive numbers.");
  }
  if (headerErrors.length) {
    return {
      questions: [],
      rows: [],
      errors: [{ rowNumber: 1, messages: headerErrors }],
      totalRows: dataRowNumbers.length,
    };
  }

  const questions: ImportedQuestion[] = [];
  const rows: QuestionImportPreview["rows"] = [];
  const errors: QuestionImportError[] = [];
  const maxDataRows = 500;
  const rowsToRead = dataRowNumbers.slice(0, maxDataRows);
  const seenQuestionTexts = new Set<string>();

  for (const rowNumber of rowsToRead) {
    const row = worksheet.getRow(rowNumber);
    const optionValues = optionColumns
      .map(({ order, column }) => ({
        order,
        option_text: cellText(row.getCell(column).value),
      }));
    const answerOrder = correctOptionOrder(
      cellText(row.getCell(headerColumns.get("correct answer")!).value),
      optionValues,
    );
    const options = optionValues
      .filter((option) => option.option_text.length > 0)
      .map((option, index) => ({
        option_text: option.option_text,
        is_correct: option.order === answerOrder,
        option_order: index + 1,
      }));

    const difficulty = cellText(
      row.getCell(headerColumns.get("difficulty")!).value,
    ).toLowerCase();
    const activeColumn = headerColumns.get("active");
    const negativeMarksColumn = headerColumns.get("negative marks");
    const activeValue = activeColumn
      ? cellText(row.getCell(activeColumn).value).toLowerCase()
      : "";
    const isActive =
      activeValue === "" ||
      activeValue === "true" ||
      activeValue === "1" ||
      activeValue === "yes" ||
      activeValue === "active";
    const invalidActiveValue =
      activeValue !== "" &&
      !["true", "1", "yes", "active", "false", "0", "no", "inactive"].includes(
        activeValue,
      );

    const parsed = importQuestionSchema.safeParse({
      question_text: cellText(row.getCell(headerColumns.get("question")!).value),
      category:
        questionCategories.find(
          (category) =>
            category.toLowerCase() ===
            cellText(row.getCell(headerColumns.get("category")!).value).toLowerCase(),
        ) ?? cellText(row.getCell(headerColumns.get("category")!).value),
      difficulty,
      marks: Number(cellText(row.getCell(headerColumns.get("marks")!).value)),
      negative_marks: negativeMarksColumn
        ? Number(cellText(row.getCell(negativeMarksColumn).value || "0"))
        : 0,
      explanation: headerColumns.has("explanation")
        ? cellText(row.getCell(headerColumns.get("explanation")!).value)
        : "",
      is_active: isActive,
      options,
    });

    const rowMessages = parsed.success
      ? []
      : parsed.error.issues.map((issue) => {
          const path = issue.path.join(".");
          return path ? `${path}: ${issue.message}` : issue.message;
        });
    if (invalidActiveValue) {
      rowMessages.push("Active must be TRUE or FALSE.");
    }
    if (answerOrder === null) {
      rowMessages.push(
        "Correct Answer must be an option letter, number, or exact option text.",
      );
    }

    if (rowMessages.length) {
      errors.push({ rowNumber, messages: rowMessages });
    } else if (parsed.success) {
      const normalizedText = normalizeQuestionText(parsed.data.question_text);
      if (seenQuestionTexts.has(normalizedText)) {
        errors.push(
          rowError(rowNumber, "This question duplicates an earlier workbook row."),
        );
      } else {
        seenQuestionTexts.add(normalizedText);
        questions.push(parsed.data);
        rows.push({ rowNumber, question: parsed.data });
      }
    }
  }

  if (dataRowNumbers.length < 50) {
    errors.push(
      rowError(1, "The workbook must contain at least 50 question rows."),
    );
  }
  if (dataRowNumbers.length > maxDataRows) {
    errors.push(
      rowError(
        dataRowNumbers[maxDataRows] ?? 1,
        "Import is limited to 500 question rows per workbook.",
      ),
    );
  }

  return { questions, rows, errors, totalRows: dataRowNumbers.length };
}

export async function createQuestionExport(questions: ExcelQuestionRow[]) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Questions");
  const optionCount = Math.max(
    4,
    ...questions.map((question) => question.options.length),
  );
  const optionHeader = (index: number) =>
    index < 26 ? `Option ${String.fromCharCode(65 + index)}` : `Option ${index + 1}`;
  const headers = [
    "Category",
    "Difficulty",
    "Question",
    ...Array.from({ length: optionCount }, (_, index) => optionHeader(index)),
    "Correct Answer",
    "Explanation",
    "Marks",
    "Negative Marks",
    "Active",
  ];

  worksheet.columns = headers.map((header) => ({
    header,
    key: header.toLowerCase().replaceAll(" ", "_"),
    width: header === "Question" ? 44 : header === "Explanation" ? 34 : 20,
  }));
  worksheet.autoFilter = `A1:${worksheet.getColumn(headers.length).letter}1`;
  styleHeader(worksheet);

  for (const question of questions) {
    const row: Record<string, string | number | boolean | null> = {
      category: question.category,
      difficulty: question.difficulty,
      question: question.question_text,
      marks: question.marks,
      negative_marks: question.negative_marks,
      explanation: question.explanation,
      active: question.is_active,
      correct_answer: (() => {
        const order =
          question.options.findIndex((option) => option.is_correct) + 1;
        return order <= 26
          ? String.fromCharCode(64 + order)
          : order;
      })(),
    };
    question.options.forEach((option, index) => {
      const header = optionHeader(index);
      row[header.toLowerCase().replaceAll(" ", "_")] = option.option_text;
    });
    worksheet.addRow(row);
  }

  return workbook.xlsx.writeBuffer();
}
