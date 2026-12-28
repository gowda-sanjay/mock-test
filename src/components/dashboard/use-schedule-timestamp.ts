"use client";

import { useEffect, useState } from "react";

export function useScheduleTimestamp(initialTimestamp: number | null = null) {
  const [timestamp, setTimestamp] = useState<number | null>(initialTimestamp);

  useEffect(() => {
    const initialUpdate = window.setTimeout(() => {
      setTimestamp(Date.now());
    }, 0);
    const interval = window.setInterval(() => {
      setTimestamp(Date.now());
    }, 1000);

    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(interval);
    };
  }, []);

  return timestamp;
}
