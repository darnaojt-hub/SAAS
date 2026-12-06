import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { changePasswordAction } from "@/actions/auth";
import { updateBusinessAction, updateSettingsAction } from "@/actions/workspace";
import { LogoInput } from "@/components/client";
import { Checkbox, Field, FieldError, Form, FormError, SelectField, SubmitButton, TextArea } from "@/components/form";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { BUSINESS_CATEGORIES, ROLE_LABEL } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { requireTenant } from "@/lib/tenant";
import { baseUrl } from "@/lib/url";

export const metadata: Metadata = { title: "Settings" };

type Biz = {
  name: string;
  slug: string;
  owner_name: string;
  address: string | null;
  contact_number: string | null;
  email: string | null;
  category: string | null;
  operating_hours: string | null;
  logo_data: string | null;
  brand_color: string | null;
  ticket_prefix: string;
  receipt_footer: string | null;
  repair_terms: string | null;
  warranty_policy: string | null;
  default_warranty_days: number;
  notify_email_on_status: boolean;
};

export default async function SettingsPage() {
  const ctx = await requireTenant();
  const owner = ctx.role === "owner";
  const b = owner
    ? await tenantTx(ctx.businessId, (d) =>
        d.one<Biz>(
          `select b.name, b.slug, b.owner_name, b.address, b.contact_number, b.email, b.category, b.operating_hours, b.logo_data, b.brand_color,
                  s.ticket_prefix, s.receipt_footer, s.repair_terms, s.warranty_policy, s.default_warranty_days, s.notify_email_on_status
             from businesses b join business_settings s on s.business_id = b.id where b.id = $1`,
          [ctx.businessId],
        ),
      )
    : null;
  const branding = ctx.ent.features.includes("branding");
  const shopUrl = b ? `${await baseUrl()}/shop/${b.slug}` : null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Settings" description={owner ? "Manage your shop profile, receipts and account." : "Manage your account."} />

      {b ? (
        <>
          <Card>
            <CardHeader
              title="Business profile"
              description="Shown on tickets, receipts and the customer tracking page."
              action={
                shopUrl ? (
                  <a href={shopUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg">
                    Public shop page <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null
              }
            />
            <Form action={updateBusinessAction} className="space-y-4 p-5">
              <FormError />
              <div>
                <label className="label">Logo</label>
                <LogoInput name="logo_data" initial={b.logo_data} />
                <FieldError name="logo_data" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field name="name" label="Business name" defaultValue={b.name} required />
                <Field name="owner_name" label="Owner name" defaultValue={b.owner_name} required />
                <Field name="contact_number" label="Contact number" defaultValue={b.contact_number ?? ""} required />
                <Field name="email" type="email" label="Business email" defaultValue={b.email ?? ""} required />
                <SelectField name="category" label="Business category" options={BUSINESS_CATEGORIES} defaultValue={b.category ?? ""} placeholder="Choose one" required />
                <Field name="operating_hours" label="Operating hours" defaultValue={b.operating_hours ?? ""} required />
                <Field name="address" label="Business address" defaultValue={b.address ?? ""} required className="sm:col-span-2" />
              </div>
              <p className="text-xs text-muted">
                Workspace address: <span className="font-mono text-fg">/shop/{b.slug}</span> (contact support to change it)
              </p>
              <div className="flex justify-end">
                <SubmitButton>Save profile</SubmitButton>
              </div>
            </Form>
          </Card>

          <Card>
            <CardHeader title="Tickets, receipts & warranty" />
            <Form action={updateSettingsAction} className="space-y-4 p-5">
              <FormError />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field name="ticket_prefix" label="Ticket number prefix" defaultValue={b.ticket_prefix} hint={`Next tickets look like ${b.ticket_prefix}-000123`} required />
                <Field name="default_warranty_days" type="number" min={0} max={3650} label="Default warranty (days)" defaultValue={b.default_warranty_days} required />
                <TextArea name="repair_terms" label="Repair terms & conditions" rows={4} defaultValue={b.repair_terms ?? ""} hint="Printed on every repair ticket." className="sm:col-span-2" />
                <TextArea name="warranty_policy" label="Warranty policy" rows={3} defaultValue={b.warranty_policy ?? ""} hint="Shown on the tracking page." className="sm:col-span-2" />
              </div>
              <div className="rounded-lg border border-border p-4">
                <div className="mb-3 flex items-center gap-2">
                  <p className="text-sm font-medium text-fg">Branding</p>
                  {!branding ? <Badge tone="gold">Professional</Badge> : null}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field name="brand_color" label="Brand color" placeholder="#22C55E" defaultValue={b.brand_color ?? ""} disabled={!branding} />
                  <Field name="receipt_footer" label="Receipt footer" defaultValue={b.receipt_footer ?? ""} placeholder="Thank you for your trust!" disabled={!branding} />
                </div>
              </div>
              <Checkbox
                name="notify_email_on_status"
                defaultChecked={b.notify_email_on_status}
                label="Email customers when a repair status changes"
                hint="Requires the customer's email and email delivery to be configured for the platform."
              />
              <div className="flex justify-end">
                <SubmitButton>Save settings</SubmitButton>
              </div>
            </Form>
          </Card>
        </>
      ) : null}

      <Card>
        <CardHeader title="Your account" description={`${ctx.user.full_name} · ${ctx.user.email} · ${ROLE_LABEL[ctx.role]}`} />
        <Form action={changePasswordAction} className="grid gap-4 p-5 sm:grid-cols-3" resetOnSuccess>
          <div className="sm:col-span-3">
            <FormError />
          </div>
          <Field name="current_password" type="password" label="Current password" autoComplete="current-password" />
          <Field name="password" type="password" label="New password" autoComplete="new-password" />
          <Field name="confirm_password" type="password" label="Confirm new password" autoComplete="new-password" />
          <div className="flex justify-end sm:col-span-3">
            <SubmitButton variant="secondary">Change password</SubmitButton>
          </div>
        </Form>
      </Card>
    </div>
  );
}
