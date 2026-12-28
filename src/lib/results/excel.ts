import ExcelJS from "exceljs";

export type ResultsExportRow = {
  student_name: string;
  student_email: string;
  college_name: string;
  test_name: string;
  submitted_at: string;
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  unanswered_questions: number;
  max_marks: number | null;
  positive_marks: number | null;
  negative_marks: number | null;
  total_marks: number;
  percentage: number;
  status: string;
  published_at: string | null;
};

export async function createResultsWorkbook(rows: ResultsExportRow[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SynSphere-SynKode Assessment Portal";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Results");
  worksheet.columns = [
    { header: "Student Name", key: "student_name", width: 28 },
    { header: "Student Email", key: "student_email", width: 34 },
    { header: "College", key: "college_name", width: 30 },
    { header: "Test", key: "test_name", width: 34 },
    { header: "Submitted At (UTC)", key: "submitted_at", width: 25 },
    { header: "Questions", key: "total_questions", width: 13 },
    { header: "Correct", key: "correct_answers", width: 12 },
    { header: "Incorrect", key: "incorrect_answers", width: 12 },
    { header: "Unanswered", key: "unanswered_questions", width: 14 },
    { header: "Maximum Marks", key: "max_marks", width: 16 },
    { header: "Positive Marks", key: "positive_marks", width: 16 },
    { header: "Negative Marks", key: "negative_marks", width: 16 },
    { header: "Obtained Marks", key: "total_marks", width: 16 },
    { header: "Percentage", key: "percentage", width: 14 },
    { header: "Status", key: "status", width: 16 },
    { header: "Published At (UTC)", key: "published_at", width: 25 },
  ];
  worksheet.addRows(rows);
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = `A1:P${Math.max(1, rows.length + 1)}`;
  const header = worksheet.getRow(1);
  header.height = 28;
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0A1F44" },
  };
  header.alignment = { vertical: "middle", wrapText: true };

  return workbook.xlsx.writeBuffer();
}
