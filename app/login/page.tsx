import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { Field, Form, FormError, SubmitButton } from "@/components/form";
import { getCurrentUser } from "@/lib/auth";
import { safeNext, str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Log in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const next = safeNext(str(sp.next), "/dashboard");
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to manage your repair shop."
      footer={
        <>
          New to FixTrack?{" "}
          <Link href="/register" className="font-medium text-fg hover:underline">
            Start a free trial
          </Link>
          <span className="mx-2">·</span>
          <Link href="/demo" className="font-medium text-fg hover:underline">
            View demo
          </Link>
        </>
      }
    >
      <Form action={loginAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <FormError />
        <Field name="email" type="email" label="Email" autoComplete="email" required autoFocus />
        <div>
          <Field name="password" type="password" label="Password" autoComplete="current-password" required />
          <div className="mt-1.5 text-right">
            <Link href="/forgot-password" className="text-xs text-muted hover:text-fg">
              Forgot password?
            </Link>
          </div>
        </div>
        <SubmitButton className="w-full" pendingText="Logging in…">
          Log in
        </SubmitButton>
      </Form>
    </AuthCard>
  );
}
