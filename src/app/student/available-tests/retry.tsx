"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function AvailableTestsRetry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
      className="rounded-lg bg-[#3B82F6] px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:cursor-wait disabled:opacity-60"
      aria-live="polite"
    >
      {pending ? "Retrying..." : "Retry"}
    </button>
  );
}
