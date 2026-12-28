import {
  DashboardError,
  PageHeading,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  AvailableTestPanels,
  type StudentTestAttempt,
  type StudentTestScheduleItem,
} from "@/components/dashboard/student-test-schedule";
import { PortalBrandBanner } from "@/components/branding/portal-branding";
import { requireProfile } from "@/lib/auth/require-profile";
import { getRequestScheduleTimestamp } from "@/lib/tests/schedule-time";
import { AvailableTestsRetry } from "./retry";

const TESTS_PAGE_SIZE = 500;

export default async function AvailableTestsPage() {
  const { profile, supabase } = await requireProfile("student");
  let tests: StudentTestScheduleItem[] = [];
  let attempts: StudentTestAttempt[] = [];
  let hasLoadError = false;

  try {
    const [testsResult, attemptsResult] = await Promise.all([
      supabase
        .from("tests")
        .select(
          "id, title, description, category, test_type, status, duration_minutes, start_at, end_at, max_attempts",
        )
        .in("status", ["published", "active", "scheduled"])
        .order("start_at", { ascending: true, nullsFirst: false })
        .range(0, TESTS_PAGE_SIZE - 1),
      supabase
        .from("test_attempts")
        .select("test_id, submitted, expires_at")
        .eq("student_id", profile.id)
        .range(0, TESTS_PAGE_SIZE - 1),
    ]);

    const error = testsResult.error ?? attemptsResult.error;
    if (error) {
      hasLoadError = true;
      console.error("Failed to load student tests", { code: error.code });
    }
    tests = testsResult.data ?? [];
    attempts = attemptsResult.data ?? [];
  } catch {
    hasLoadError = true;
    console.error("Student test queries failed unexpectedly");
  }

  const initialTimestamp = await getRequestScheduleTimestamp();

  return (
    <DashboardShell
      portal="student"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Assessments"
        title="Available tests"
        description="Review open assessments and verify your college access code when you're ready to begin."
      />
      <PortalBrandBanner />
      {hasLoadError ? (
        <div className="space-y-3">
          <DashboardError message="Available assessments could not be loaded. Check your connection or try again." />
          <AvailableTestsRetry />
        </div>
      ) : (
        <AvailableTestPanels
          tests={tests}
          attempts={attempts}
          initialTimestamp={initialTimestamp}
        />
      )}
    </DashboardShell>
  );
}
