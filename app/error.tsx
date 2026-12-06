"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold text-fg">Something went wrong</h1>
      <p className="max-w-sm text-sm text-muted">An unexpected error occurred. Please try again. If it keeps happening, contact support{error.digest ? ` with code ${error.digest}` : ""}.</p>
      <button type="button" onClick={reset} className="mt-2 h-9 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg">
        Try again
      </button>
    </div>
  );
}
