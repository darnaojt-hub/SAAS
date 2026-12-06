import type { Metadata } from "next";
import { createTicketAction } from "@/actions/workspace";
import { Field, Form, FormError, SubmitButton, TextArea } from "@/components/form";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { tenantTx } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { getSystemSettings } from "@/lib/plans";
import { requireTenant } from "@/lib/tenant";

export const metadata: Metadata = { title: "Help and Support" };

const HELP = [
  ["How do customers track their repair?", "Every repair order has a QR code and a private link. Print the ticket or copy the link from the repair page and send it by SMS or Messenger."],
  ["How do I ask a customer to approve a price?", "Open the repair, go to Customer approval, enter the amount and what needs to be done. The customer approves or declines on their tracking page."],
  ["How do I print on a thermal printer?", "On a repair, choose Print → 58mm or 80mm. In the print dialog select your thermal printer and set margins to none."],
  ["How do I add a technician?", "Owners can open Team Members, create a login with a temporary password and share it with the technician."],
  ["What happens when my plan expires?", "Your records stay viewable. Creating new repairs and customers pauses until you renew on the Subscription page."],
];

export default async function SupportPage() {
  const ctx = await requireTenant();
  const [tickets, settings] = await Promise.all([
    tenantTx(ctx.businessId, (d) =>
      d.q<{ id: string; subject: string; body: string; status: string; admin_reply: string | null; created_at: Date; replied_at: Date | null }>(
        `select id, subject, body, status, admin_reply, created_at, replied_at from support_tickets where business_id = $1 order by created_at desc limit 30`,
        [ctx.businessId],
      ),
    ),
    getSystemSettings(),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="Help and Support" description={settings.support_email ? `You can also email us at ${settings.support_email}.` : "Send us a message and we'll reply here."} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Quick answers" />
          <div className="divide-y divide-border">
            {HELP.map(([q, a]) => (
              <details key={q} className="group px-5 py-3">
                <summary className="cursor-pointer list-none text-[13.5px] font-medium text-fg">{q}</summary>
                <p className="mt-1.5 text-[13px] text-muted">{a}</p>
              </details>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Contact support" />
          <Form action={createTicketAction} className="space-y-4 p-5" resetOnSuccess>
            <FormError />
            <Field name="subject" label="Subject" required />
            <TextArea name="body" label="How can we help?" rows={5} required />
            <SubmitButton className="w-full">Send message</SubmitButton>
          </Form>
        </Card>
      </div>
      <Card>
        <CardHeader title="Your requests" />
        {tickets.length ? (
          <ul className="divide-y divide-border">
            {tickets.map((t) => (
              <li key={t.id} className="px-5 py-4 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium text-fg">{t.subject}</p>
                  <Badge tone={t.status === "closed" ? "neutral" : t.status === "in_progress" ? "info" : "gold"}>{t.status.replace("_", " ")}</Badge>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-muted">{t.body}</p>
                <p className="mt-1 text-xs text-muted">{fmtDateTime(t.created_at)}</p>
                {t.admin_reply ? (
                  <div className="mt-3 rounded-lg border border-accent/20 bg-accent/5 p-3">
                    <p className="text-xs font-medium text-accent">FixTrack support · {fmtDateTime(t.replied_at)}</p>
                    <p className="mt-1 whitespace-pre-wrap text-fg">{t.admin_reply}</p>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-8 text-center text-[13px] text-muted">No support requests yet.</p>
        )}
      </Card>
    </div>
  );
}
