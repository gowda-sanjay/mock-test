export type SchedulableTest = {
  status: string;
  start_at: string | null;
  end_at: string | null;
};

export function canStartTest(test: SchedulableTest, now: number) {
  if (!["published", "active", "scheduled"].includes(test.status)) {
    return false;
  }

  const startsAt = test.start_at ? Date.parse(test.start_at) : null;
  const endsAt = test.end_at ? Date.parse(test.end_at) : null;

  if (
    test.status === "scheduled" &&
    (startsAt === null || endsAt === null)
  ) {
    return false;
  }
  if (startsAt !== null && startsAt > now) return false;
  if (endsAt !== null && endsAt <= now) return false;
  return true;
}

export function isUpcomingTest(test: SchedulableTest, now: number) {
  if (!["published", "scheduled"].includes(test.status) || !test.start_at) {
    return false;
  }

  const startsAt = Date.parse(test.start_at);
  const endsAt = test.end_at ? Date.parse(test.end_at) : null;
  if (test.status === "scheduled" && endsAt === null) return false;

  return startsAt > now && (endsAt === null || endsAt > now);
}
