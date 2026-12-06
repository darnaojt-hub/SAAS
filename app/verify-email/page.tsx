import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logoutAction, resendVerificationAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { Form, FormError, FormSuccess, SubmitButton } from "@/components/form";
import { Alert } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { emailEnabled } from "@/lib/email";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Verify your email" };
export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.email_verified_at || !emailEnabled()) redirect("/dashboard");
  return (
    <AuthCard title="Check your email" subtitle={<>We sent a verification link to <span className="text-fg">{user.email}</span>.</>}>
      <div className="space-y-4">
        {str(sp.invalid) ? <Alert tone="danger" title="That link is invalid or expired.">Send yourself a new one below.</Alert> : null}
        <p className="text-sm text-muted">Open the link in the email to continue. It can take a minute to arrive — check your spam folder too.</p>
        <Form action={resendVerificationAction} className="space-y-3" successToast={false}>
          <FormError />
          <FormSuccess />
          <SubmitButton variant="outline" className="w-full" pendingText="Sending…">
            Resend verification email
          </SubmitButton>
        </Form>
        <form action={logoutAction}>
          <button type="submit" className="w-full text-center text-[13px] text-muted hover:text-fg">
            Use a different account
          </button>
        </form>
      </div>
    </AuthCard>
  );
}
