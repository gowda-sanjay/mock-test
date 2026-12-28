import { Award } from "lucide-react";
import {
  DashboardError,
  EmptyState,
  formatDate,
  PageHeading,
  Panel,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { PortalBrandBanner } from "@/components/branding/portal-branding";
import { requireProfile } from "@/lib/auth/require-profile";

export default async function StudentResultsPage() {
  const { profile, supabase } = await requireProfile("student");
  const { data: results, error: resultsError } = await supabase
    .from("results")
    .select(
      "id, test_id, total_questions, correct_answers, incorrect_answers, unanswered_questions, max_marks, total_marks, percentage, created_at",
    )
    .eq("student_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(100);

  const resultRows = results ?? [];
  const resultIds = resultRows.map((result) => result.id);
  const testIds = [...new Set(resultRows.map((result) => result.test_id))];
  const [publicationResult, testsResult] = await Promise.all([
    resultIds.length
      ? supabase
          .from("result_publications")
          .select("result_id, published_at")
          .in("result_id", resultIds)
      : Promise.resolve({ data: [], error: null }),
    testIds.length
      ? supabase
          .from("tests")
          .select("id, title, passing_percentage")
          .in("id", testIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const error = resultsError ?? publicationResult.error ?? testsResult.error;
  if (error) {
    console.error("Student published results query failed", { code: error.code });
  }

  const publicationByResult = new Map(
    (publicationResult.data ?? []).map((publication) => [
      publication.result_id,
      publication.published_at,
    ]),
  );
  const testById = new Map(
    (testsResult.data ?? []).map((test) => [test.id, test]),
  );

  return (
    <DashboardShell
      portal="student"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="My assessments"
        title="My results"
        description="View results that have been approved and published by your administrator."
      />

      <PortalBrandBanner />

      {error ? (
        <DashboardError message="Published results could not be loaded. Please retry." />
      ) : resultRows.length ? (
        <Panel title="Published test results">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-3 font-semibold">Test</th>
                  <th className="px-3 py-3 font-semibold">Published</th>
                  <th className="px-3 py-3 font-semibold">Score</th>
                  <th className="px-3 py-3 font-semibold">Percentage</th>
                  <th className="px-3 py-3 font-semibold">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resultRows.map((result) => {
                  const test = testById.get(result.test_id);
                  const percentage = Number(result.percentage);
                  const passingPercentage = Number(
                    test?.passing_percentage ?? 0,
                  );
                  const passed = percentage >= passingPercentage;
                  const maxMarks =
                    result.max_marks === null
                      ? null
                      : Number(result.max_marks);
                  return (
                    <tr key={result.id}>
                      <td className="px-3 py-4">
                        <p className="font-semibold text-[#0A1F44]">
                          {test?.title ?? "Assessment"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {result.correct_answers} correct · {result.incorrect_answers} incorrect ·{" "}
                          {result.unanswered_questions} unanswered
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                        {formatDate(publicationByResult.get(result.id) ?? null)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 font-semibold text-slate-700">
                        {Number(result.total_marks).toFixed(2)}
                        {maxMarks === null ? "" : ` / ${maxMarks.toFixed(2)}`}
                      </td>
                      <td className="px-3 py-4 font-semibold text-[#0A1F44]">
                        {percentage.toFixed(2)}%
                      </td>
                      <td className="px-3 py-4">
                        {test ? (
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              passed
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {passed ? "Pass" : "Fail"}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Passing threshold unavailable
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Only published results are shown. Pending or rejected results are not visible here.
          </p>
        </Panel>
      ) : (
        <EmptyState
          title="No published results yet"
          description="Once your administrator approves and publishes a result, it will appear here."
          icon={Award}
        />
      )}
    </DashboardShell>
  );
}
