import type { Metadata } from "next";
import Link from "next/link";
import { resetPasswordAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { Field, Form, FormError, SubmitButton } from "@/components/form";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const token = str((await searchParams).token);
  return (
    <AuthCard title="Choose a new password" subtitle="You'll be signed out of other devices.">
      {token ? (
        <Form action={resetPasswordAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          <FormError />
          <Field name="password" type="password" label="New password" autoComplete="new-password" required autoFocus />
          <Field name="confirm_password" type="password" label="Confirm new password" autoComplete="new-password" required />
          <SubmitButton className="w-full">Update password</SubmitButton>
        </Form>
      ) : (
        <p className="text-sm text-muted">
          This link is missing its reset code.{" "}
          <Link href="/forgot-password" className="text-fg underline">
            Request a new link
          </Link>
          .
        </p>
      )}
    </AuthCard>
  );
}
