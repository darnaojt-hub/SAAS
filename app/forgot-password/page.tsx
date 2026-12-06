import type { Metadata } from "next";
import Link from "next/link";
import { forgotPasswordAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { Field, Form, FormError, FormSuccess, SubmitButton } from "@/components/form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a reset link."
      footer={
        <Link href="/login" className="font-medium text-fg hover:underline">
          Back to log in
        </Link>
      }
    >
      <Form action={forgotPasswordAction} className="space-y-4" successToast={false}>
        <FormError />
        <FormSuccess />
        <Field name="email" type="email" label="Email" autoComplete="email" required autoFocus />
        <SubmitButton className="w-full" pendingText="Sending…">
          Send reset link
        </SubmitButton>
      </Form>
    </AuthCard>
  );
}
