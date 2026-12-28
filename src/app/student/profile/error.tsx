"use client";

import { DashboardRouteError } from "@/components/dashboard/dashboard-route-feedback";

export default function StudentProfileError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <DashboardRouteError reset={reset} />;
}
