import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { registerAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { Checkbox, Field, FieldError, Form, FormError, SubmitButton } from "@/components/form";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Start your free trial" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <AuthCard
      title="Start your free trial"
      subtitle="14 days of Professional features. No credit card required."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-fg hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <Form action={registerAction} className="space-y-4">
        <FormError />
        <Field name="full_name" label="Your name" autoComplete="name" required autoFocus />
        <Field name="email" type="email" label="Email" autoComplete="email" required />
        <Field name="password" type="password" label="Password" autoComplete="new-password" hint="At least 8 characters with letters and numbers." required />
        <Field name="confirm_password" type="password" label="Confirm password" autoComplete="new-password" required />
        <div>
          <Checkbox
            name="agree"
            label={
              <span className="text-[13px] text-muted">
                I agree to the{" "}
                <Link href="/terms" target="_blank" className="text-fg underline-offset-2 hover:underline">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link href="/privacy" target="_blank" className="text-fg underline-offset-2 hover:underline">
                  Privacy Policy
                </Link>
                .
              </span>
            }
          />
          <FieldError name="agree" />
        </div>
        <SubmitButton className="w-full" pendingText="Creating account…">
          Create account
        </SubmitButton>
      </Form>
    </AuthCard>
  );
}
