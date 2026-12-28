import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type StudentDataExportType = "students" | "results" | "reports";
export type StudentDataExportFilters = Record<
  string,
  string | boolean | null
>;

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, max-age=0, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
};

export function privateExportHeaders(contentDisposition: string) {
  return {
    ...NO_STORE_HEADERS,
    "Content-Type":
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": contentDisposition,
  };
}

export function exportErrorResponse(message: string, status = 500) {
  return Response.json(
    { message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function auditStudentDataExport({
  supabase,
  exportType,
  filters,
  recordCount,
}: {
  supabase: SupabaseServerClient;
  exportType: StudentDataExportType;
  filters: StudentDataExportFilters;
  recordCount: number;
}) {
  const { data, error } = await supabase.rpc("audit_student_data_export", {
    p_export_type: exportType,
    p_filters: filters,
    p_record_count: recordCount,
  });

  if (error || typeof data !== "string") {
    console.error("Student data export audit failed", {
      code: error?.code ?? "invalid_audit_id",
    });
    return false;
  }

  return true;
}
