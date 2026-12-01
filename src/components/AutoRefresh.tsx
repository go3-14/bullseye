"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Poll the server component tree so everyone sees picks and results soon after they happen. */
export default function AutoRefresh({ intervalMs = 4000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs]);
  return null;
}
