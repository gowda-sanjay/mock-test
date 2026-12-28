import { EmptyState, formatDate } from "@/components/dashboard/dashboard-ui";
import { ScrollText } from "lucide-react";

export type AuditLogEntry = {
  id: string;
  actor_name: string;
  actor_role: "super_admin" | "student" | "system";
  action: string;
  entity_type: string;
  entity_id: string | null;
  changed_fields: string[];
  created_at: string;
};

const actionLabels: Record<string, string> = {
  student_created: "Student profile created",
  student_updated: "Student profile updated",
  student_deleted: "Student profile deleted",
  college_created: "College created",
  college_updated: "College updated",
  college_activated: "College activated",
  college_deactivated: "College deactivated",
  college_deleted: "College deleted",
  access_code_generated: "Access code generated",
  access_code_updated: "Access code settings updated",
  access_code_activated: "Access code activated",
  access_code_deactivated: "Access code deactivated",
  access_code_deleted: "Access code deleted",
  question_created: "Question created",
  question_updated: "Question updated",
  question_deleted: "Question deleted",
  question_option_created: "Question answer option created",
  question_option_updated: "Question answer option updated",
  question_option_deleted: "Question answer option deleted",
  test_created: "Test created",
  test_updated: "Test updated",
  test_published: "Test published",
  test_completed: "Test completed",
  test_deactivated: "Test deactivated",
  test_deleted: "Test deleted",
  result_approved: "Result approved",
  result_rejected: "Result rejected",
  result_published: "Result published",
  student_records_exported: "Student records exported",
  student_results_exported: "Student results exported",
  student_analytics_exported: "Student analytics exported",
  platform_settings_updated: "Platform settings updated",
};

export function AuditLogTable({ entries }: { entries: AuditLogEntry[] }) {
  if (!entries.length) {
    return (
      <EmptyState
        title="No audit events yet"
        description="Important administrative and student-profile changes will appear here."
        icon={ScrollText}
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[850px] text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Date and time</th>
            <th className="px-3 py-2 font-semibold">Actor</th>
            <th className="px-3 py-2 font-semibold">Action</th>
            <th className="px-3 py-2 font-semibold">Related record</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {entries.map((entry) => (
            <tr key={entry.id} className="align-top">
              <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">
                {formatDate(entry.created_at)}
              </td>
              <td className="px-3 py-3">
                <p className="font-semibold text-[#0A1F44]">{entry.actor_name}</p>
                <p className="mt-0.5 text-xs capitalize text-slate-500">
                  {entry.actor_role === "super_admin"
                    ? "Super Admin"
                    : entry.actor_role === "student"
                      ? "Student"
                      : "System / Auth flow"}
                </p>
              </td>
              <td className="px-3 py-3">
                <p className="font-medium text-slate-800">
                  {actionLabels[entry.action] ?? entry.action.replaceAll("_", " ")}
                </p>
                {entry.changed_fields.length > 0 && (
                  <p className="mt-1 max-w-md text-xs text-slate-500">
                    Changed: {entry.changed_fields.join(", ")}
                  </p>
                )}
              </td>
              <td className="px-3 py-3 text-xs text-slate-600">
                <span className="capitalize">{entry.entity_type.replaceAll("_", " ")}</span>
                {entry.entity_id && (
                  <span className="mt-1 block font-mono text-[10px] text-slate-400">
                    {entry.entity_id}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-slate-400">
        Showing the most recent {entries.length} events. Audit records are read-only.
      </p>
    </div>
  );
}
