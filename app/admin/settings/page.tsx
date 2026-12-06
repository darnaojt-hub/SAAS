import type { Metadata } from "next";
import { requireSuperAdmin } from "@/lib/tenant";
import { updateSystemSettingsAction } from "@/actions/admin";
import { Field, Form, FormError, SubmitButton } from "@/components/form";
import { Alert, Card, CardHeader, PageHeader } from "@/components/ui";
import { emailEnabled } from "@/lib/email";
import { getSystemSettings } from "@/lib/plans";

export const metadata: Metadata = { title: "System Settings" };

export default async function AdminSettingsPage() {
  await requireSuperAdmin();
  const s = await getSystemSettings();
  const integrations = [
    { name: "Transactional email (Resend)", ok: emailEnabled(), env: "RESEND_API_KEY, EMAIL_FROM" },
    { name: "PayMongo automated payments", ok: false, env: "Not implemented yet — manual GCash verification is used" },
    { name: "SMS notifications", ok: false, env: "Not implemented yet (Phase 3)" },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="System Settings" />
      <Card>
        <CardHeader title="Payments & contact" description="Shown to shop owners on the Subscription page and on the landing page." />
        <Form action={updateSystemSettingsAction} className="space-y-4 p-5">
          <FormError />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="gcash_number" label="GCash number for subscriptions" defaultValue={s.gcash_number ?? ""} placeholder="0917 123 4567" />
            <Field name="gcash_name" label="GCash account name" defaultValue={s.gcash_name ?? ""} />
            <Field name="support_email" type="email" label="Support email" defaultValue={s.support_email ?? ""} className="sm:col-span-2" />
          </div>
          <div className="flex justify-end">
            <SubmitButton>Save settings</SubmitButton>
          </div>
        </Form>
      </Card>
      <Card>
        <CardHeader title="Integrations" description="Configured through server environment variables." />
        <ul className="divide-y divide-border">
          {integrations.map((i) => (
            <li key={i.name} className="flex items-center justify-between gap-4 px-5 py-3 text-[13px]">
              <div>
                <p className="font-medium text-fg">{i.name}</p>
                <p className="text-xs text-muted">{i.env}</p>
              </div>
              <span className={i.ok ? "text-xs font-medium text-accent" : "text-xs text-muted"}>{i.ok ? "Configured" : "Off"}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Alert tone="info" title="Backups">
        Enable automated backups on the Postgres service in Railway (Service → Backups) and keep at least daily snapshots.
      </Alert>
    </div>
  );
}
