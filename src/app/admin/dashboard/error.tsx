"use client";

import { DashboardRouteError } from "@/components/dashboard/dashboard-route-feedback";

export default function AdminDashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <DashboardRouteError reset={reset} />;
}
