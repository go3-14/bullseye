"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";

/** Run a server action, track pending/error state, and refresh on success. */
export function useRunAction() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run<T extends object>(
    action: () => Promise<ActionResult<T>>,
    onSuccess?: (result: { ok: true } & T) => void,
  ) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onSuccess?.(result);
        router.refresh();
      } catch {
        setError("Network problem. Please try again.");
      }
    });
  }

  return { run, error, pending, setError };
}
