import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { claimSuperAdminAction } from "@/actions/auth";
import { AuthCard } from "@/components/auth-card";
import { Field, Form, FormError, SubmitButton } from "@/components/form";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/tenant";

export const metadata: Metadata = { title: "Platform setup" };
export const dynamic = "force-dynamic";

export default async function AdminSetupPage() {
  const user = await requireUser();
  if (user.platform_role === "super_admin") redirect("/admin");
  const existing = await db.one(`select 1 from users where platform_role = 'super_admin'`);
  return (
    <AuthCard title="Platform administrator setup" subtitle={`Signed in as ${user.email}`}>
      {existing ? (
        <p className="text-sm text-muted">A platform administrator already exists. This page is no longer available.</p>
      ) : (
        <Form action={claimSuperAdminAction} className="space-y-4">
          <FormError />
          <p className="text-[13px] text-muted">
            Enter the one-time <span className="kbd">ADMIN_SETUP_CODE</span> from your server&apos;s environment variables to make this
            account the platform super administrator.
          </p>
          <Field name="code" label="Setup code" autoComplete="off" required />
          <SubmitButton className="w-full">Claim administrator access</SubmitButton>
        </Form>
      )}
    </AuthCard>
  );
}
