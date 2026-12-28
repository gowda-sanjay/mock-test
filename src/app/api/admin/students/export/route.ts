import { requireProfile } from "@/lib/auth/require-profile";
import { createStudentWorkbook, type StudentExportRow } from "@/lib/students/excel";
import {
  auditStudentDataExport,
  exportErrorResponse,
  privateExportHeaders,
} from "@/lib/audit/exports";
import { studentFiltersSchema } from "@/lib/validations/student-management";

export const runtime = "nodejs";

const EXPORT_PAGE_SIZE = 500;
const MAX_EXPORT_ROWS = 10_000;

function escapeSearchTerm(value: string) {
  return value.replace(/[\\\"%_]/g, "\\$&");
}

export async function GET(request: Request) {
  const { supabase } = await requireProfile("super_admin");
  const searchParams = new URL(request.url).searchParams;
  const parsedFilters = studentFiltersSchema.safeParse({
    search: searchParams.get("search") ?? "",
    collegeId: searchParams.get("collegeId") ?? "",
    status: searchParams.get("status") ?? "all",
    page: "1",
  });
  if (!parsedFilters.success) {
    return exportErrorResponse("The student export filters are invalid.", 400);
  }

  const filters = parsedFilters.data;
  const searchTerm = filters.search.replace(/[\u0000-\u001f\u007f]/g, "");
  const rows: StudentExportRow[] = [];

  for (let offset = 0; ; offset += EXPORT_PAGE_SIZE) {
    let query = supabase
      .from("profiles")
      .select(
        "id, full_name, contact_number, email, college_id, qualification, department, semester, cgpa, address, gender, is_active, created_at",
      )
      .eq("role", "student")
      .order("created_at", { ascending: false });

    if (filters.search && searchTerm) {
      const escaped = escapeSearchTerm(searchTerm);
      query = query.or(
        `full_name.ilike."%${escaped}%",email.ilike."%${escaped}%",contact_number.ilike."%${escaped}%"`,
      );
    } else if (filters.search) {
      query = query.eq("id", "00000000-0000-0000-0000-000000000000");
    }
    if (filters.collegeId) {
      query = query.eq("college_id", filters.collegeId);
    }
    if (filters.status === "active") {
      query = query.eq("is_active", true);
    } else if (filters.status === "inactive") {
      query = query.eq("is_active", false);
    }

    const { data, error } = await query.range(
      offset,
      offset + EXPORT_PAGE_SIZE - 1,
    );
    if (error) {
      console.error("Student export query failed", { code: error.code });
      return exportErrorResponse(
        "Student records could not be exported. Please retry.",
      );
    }

    const students = data ?? [];
    if (rows.length + students.length > MAX_EXPORT_ROWS) {
      return exportErrorResponse(
        `This export exceeds the ${MAX_EXPORT_ROWS.toLocaleString()}-student limit. Narrow the filters and try again.`,
        413,
      );
    }
    const collegeIds = [
      ...new Set(
        students
          .map((student) => student.college_id)
          .filter((id): id is string => id !== null),
      ),
    ];
    const { data: colleges, error: collegeError } = collegeIds.length
      ? await supabase
          .from("colleges")
          .select("id, name")
          .in("id", collegeIds)
      : { data: [], error: null };
    if (collegeError) {
      console.error("Student export college lookup failed", {
        code: collegeError.code,
      });
      return exportErrorResponse(
        "Student records could not be exported. Please retry.",
      );
    }
    const collegeNames = new Map(
      (colleges ?? []).map((college) => [college.id, college.name]),
    );

    rows.push(
      ...students.map((student) => ({
        full_name: student.full_name,
        contact_number: student.contact_number,
        email: student.email,
        college: student.college_id
          ? collegeNames.get(student.college_id) ?? "Unavailable"
          : "Not assigned",
        qualification: student.qualification ?? "",
        department: student.department ?? "",
        semester: student.semester ?? "",
        cgpa: student.cgpa === null ? null : Number(student.cgpa),
        address: student.address ?? "",
        gender: student.gender ?? "",
        status: student.is_active ? "Active" : "Inactive",
        registered_at: student.created_at,
      })),
    );

    if (students.length < EXPORT_PAGE_SIZE) break;
  }

  try {
    const workbook = await createStudentWorkbook(rows);
    const audited = await auditStudentDataExport({
      supabase,
      exportType: "students",
      filters: {
        search_applied: Boolean(filters.search && searchTerm),
        college_id: filters.collegeId ?? null,
        status: filters.status,
      },
      recordCount: rows.length,
    });
    if (!audited) {
      return exportErrorResponse(
        "The export could not be completed because its audit record could not be saved.",
      );
    }

    return new Response(new Uint8Array(workbook), {
      headers: privateExportHeaders(
        'attachment; filename="synkode-students.xlsx"',
      ),
    });
  } catch {
    console.error("Excel student export could not be generated");
    return exportErrorResponse(
      "The Excel student export could not be generated. Please retry.",
    );
  }
}
