"use client";

import Link from "next/link";
import { BookOpenCheck, CalendarClock, Clock3 } from "lucide-react";
import {
  EmptyState,
  formatDate,
  Panel,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { canStartTest, isUpcomingTest } from "@/lib/tests/schedule";
import { useScheduleTimestamp } from "./use-schedule-timestamp";

export type StudentTestScheduleItem = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  test_type: string;
  status: string;
  duration_minutes: number;
  start_at: string | null;
  end_at: string | null;
  max_attempts?: number;
};

export type StudentTestAttempt = {
  test_id: string;
  submitted: boolean;
  expires_at: string;
};

export function TestScheduleStats({
  tests,
}: {
  tests: StudentTestScheduleItem[];
}) {
  const now = useScheduleTimestamp();
  const availableCount =
    now === null ? "—" : tests.filter((test) => canStartTest(test, now)).length;
  const upcomingCount =
    now === null ? "—" : tests.filter((test) => isUpcomingTest(test, now)).length;

  return (
    <>
      <StatCard
        label="Available tests"
        value={availableCount}
        description="Assessments available to start"
        icon={BookOpenCheck}
        tone="blue"
      />
      <StatCard
        label="Upcoming tests"
        value={upcomingCount}
        description="Scheduled for a future date"
        icon={CalendarClock}
        tone="cyan"
      />
    </>
  );
}

function TestList({
  tests,
  now,
  attempts = [],
  allowStart = true,
  emptyTitle,
  emptyDescription,
}: {
  tests: StudentTestScheduleItem[];
  now: number | null;
  attempts?: StudentTestAttempt[];
  allowStart?: boolean;
  emptyTitle: string;
  emptyDescription: string;
}) {
  if (now === null) {
    return (
      <EmptyState
        title="Checking test schedule"
        description="Availability will update as soon as the schedule is checked."
        icon={Clock3}
      />
    );
  }

  if (!tests.length) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        icon={BookOpenCheck}
      />
    );
  }

  const attemptsByTest = new Map<string, StudentTestAttempt[]>();
  for (const attempt of attempts) {
    const current = attemptsByTest.get(attempt.test_id) ?? [];
    current.push(attempt);
    attemptsByTest.set(attempt.test_id, current);
  }

  return (
    <div className="space-y-3">
      {tests.map((test) => {
        const testAttempts = attemptsByTest.get(test.id) ?? [];
        const inProgress = testAttempts.some(
          (attempt) =>
            !attempt.submitted && Date.parse(attempt.expires_at) > now,
        );
        const hasAttempts =
          test.max_attempts === undefined ||
          testAttempts.length < test.max_attempts ||
          inProgress;

        return (
          <article
            key={test.id}
            className="flex flex-col justify-between gap-4 rounded-xl border border-slate-100 p-4 sm:flex-row sm:items-center"
          >
            <div className="min-w-0">
              <h3 className="font-semibold text-[#0A1F44]">{test.title}</h3>
              {test.description && (
                <p className="mt-1 line-clamp-2 text-sm leading-5 text-slate-500">
                  {test.description}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>{test.category || "Assessment"}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock3 size={13} /> {test.duration_minutes} minutes
                </span>
                {test.start_at && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock size={13} /> {formatDate(test.start_at)}
                  </span>
                )}
              </div>
            </div>
            {allowStart && hasAttempts ? (
              <Link
                href={`/student/tests/${test.id}/start`}
                className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600"
              >
                {inProgress ? "Continue Test" : "Start Test"}
              </Link>
            ) : allowStart ? (
              <span className="shrink-0 rounded-lg bg-slate-100 px-4 py-2.5 text-center text-sm font-medium text-slate-500">
                Attempt limit reached
              </span>
            ) : (
              <span className="shrink-0 text-xs font-semibold text-blue-700">
                Opens {formatDate(test.start_at)}
              </span>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function DashboardAvailableTestPanel({
  tests,
  attempts,
}: {
  tests: StudentTestScheduleItem[];
  attempts: StudentTestAttempt[];
}) {
  const now = useScheduleTimestamp();
  const available =
    now === null ? [] : tests.filter((test) => canStartTest(test, now));

  return (
    <Panel
      title="Available tests"
      description="Published assessments you can take now"
      action={
        <Link
          href="/student/available-tests"
          className="text-xs font-semibold text-[#3B82F6] hover:text-blue-700"
        >
          Browse tests
        </Link>
      }
    >
      <TestList
        tests={available.slice(0, 5)}
        now={now}
        attempts={attempts}
        emptyTitle="No tests available right now"
        emptyDescription="Published assessments will appear here when their schedule is open."
      />
    </Panel>
  );
}

export function DashboardUpcomingTestPanel({
  tests,
}: {
  tests: StudentTestScheduleItem[];
}) {
  const now = useScheduleTimestamp();
  const upcoming =
    now === null ? [] : tests.filter((test) => isUpcomingTest(test, now));

  return (
    <Panel
      title="Upcoming scheduled tests"
      description="Plan ahead for your next assessment"
    >
      <TestList
        tests={upcoming.slice(0, 5)}
        now={now}
        allowStart={false}
        emptyTitle="Nothing scheduled yet"
        emptyDescription="Upcoming tests will be listed here as soon as they are scheduled."
      />
    </Panel>
  );
}

export function AvailableTestPanels({
  tests,
  attempts,
  initialTimestamp,
}: {
  tests: StudentTestScheduleItem[];
  attempts: StudentTestAttempt[];
  initialTimestamp: number;
}) {
  const now = useScheduleTimestamp(initialTimestamp) ?? initialTimestamp;
  const available = tests.filter((test) => canStartTest(test, now));
  const upcoming = tests.filter((test) => isUpcomingTest(test, now));

  return (
    <div className="space-y-6">
      <Panel
        title="Available now"
        description="Access code verification is required when starting an assessment."
      >
        <TestList
          tests={available}
          now={now}
          attempts={attempts}
          emptyTitle="No tests available right now"
          emptyDescription="Published assessments will appear here while their schedule is open."
        />
      </Panel>
      <Panel title="Scheduled tests" description="Upcoming assessments">
        <TestList
          tests={upcoming}
          now={now}
          attempts={attempts}
          allowStart={false}
          emptyTitle="Nothing scheduled yet"
          emptyDescription="Upcoming assessments will appear here when they are scheduled."
        />
      </Panel>
    </div>
  );
}
