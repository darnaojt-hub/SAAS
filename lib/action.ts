import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

export type ActionState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  /** Changes on every response so client effects (toasts) re-run. */
  ts?: number;
  data?: Record<string, string | number | boolean | null>;
  /** In-app path the form navigates to on success (client-side; avoids action redirects). */
  redirect?: string;
};

export const initialState: ActionState = { ok: false };

/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function zodErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/**
 * Wraps a server action so validation and expected failures come back as state
 * the form can render, while redirects/notFound still propagate.
 */
export function safeAction<A extends unknown[]>(fn: (...args: A) => Promise<Partial<ActionState> | void>) {
  return async (...args: A): Promise<ActionState> => {
    try {
      const r = await fn(...args);
      return { ok: true, ...(r ?? {}), ts: Date.now() };
    } catch (err) {
      unstable_rethrow(err);
      if (err instanceof z.ZodError) {
        return { ok: false, message: "Please check the highlighted fields.", errors: zodErrors(err), ts: Date.now() };
      }
      if (err instanceof AppError) {
        return { ok: false, message: err.message, errors: err.field ? { [err.field]: err.message } : undefined, ts: Date.now() };
      }
      const code = (err as { code?: string })?.code;
      if (code === "23505") {
        return { ok: false, message: "That record already exists.", ts: Date.now() };
      }
      console.error("[action] unexpected error", err);
      return { ok: false, message: "Something went wrong. Please try again.", ts: Date.now() };
    }
  };
}
