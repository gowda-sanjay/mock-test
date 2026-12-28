import ExcelJS from "exceljs";

export type StudentExportRow = {
  full_name: string;
  contact_number: string | null;
  email: string;
  college: string;
  qualification: string;
  department: string;
  semester: string;
  cgpa: number | null;
  address: string;
  gender: string;
  status: string;
  registered_at: string;
};

function safeText(value: string | null) {
  if (!value) return "";
  return /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
}

export async function createStudentWorkbook(rows: StudentExportRow[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SynSphere-SynKode Assessment Portal";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Students");
  worksheet.columns = [
    { header: "Full Name", key: "full_name", width: 28 },
    { header: "Contact Number", key: "contact_number", width: 18 },
    { header: "Email", key: "email", width: 34 },
    { header: "College", key: "college", width: 30 },
    { header: "Qualification", key: "qualification", width: 26 },
    { header: "Department", key: "department", width: 24 },
    { header: "Semester / Year", key: "semester", width: 18 },
    { header: "CGPA", key: "cgpa", width: 12 },
    { header: "Address", key: "address", width: 42 },
    { header: "Gender", key: "gender", width: 20 },
    { header: "Status", key: "status", width: 14 },
    { header: "Registered At (UTC)", key: "registered_at", width: 25 },
  ];
  worksheet.addRows(
    rows.map((row) => ({
      ...row,
      full_name: safeText(row.full_name),
      contact_number: safeText(row.contact_number),
      email: safeText(row.email),
      college: safeText(row.college),
      qualification: safeText(row.qualification),
      department: safeText(row.department),
      semester: safeText(row.semester),
      address: safeText(row.address),
      gender: safeText(row.gender),
    })),
  );
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  worksheet.autoFilter = `A1:L${Math.max(1, rows.length + 1)}`;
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
