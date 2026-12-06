import { Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { replyTicketAction } from "@/actions/admin";
import { ParamSelect } from "@/components/filters";
import { Form, SelectField, SubmitButton, TextArea } from "@/components/form";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";
import { fmtDateTime } from "@/lib/format";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Support Tickets" };

export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireSuperAdmin();
  const status = str((await searchParams).status);
  const valid = ["open", "in_progress", "closed"].includes(status);
  const rows = await db.q<{
    id: string;
    business_id: string;
    business: string;
    author: string | null;
    author_email: string | null;
    subject: string;
    body: string;
    status: string;
    admin_reply: string | null;
    created_at: Date;
  }>(
    `select t.id, t.business_id, b.name as business, u.full_name as author, u.email as author_email, t.subject, t.body, t.status, t.admin_reply, t.created_at
       from support_tickets t join businesses b on b.id = t.business_id left join users u on u.id = t.created_by
      where ($1::text is null or t.status = $1)
      order by case t.status when 'open' then 0 when 'in_progress' then 1 else 2 end, t.created_at desc limit 200`,
    [valid ? status : null],
  );
  return (
    <div>
      <PageHeader title="Support Tickets" />
      <div className="mb-4">
        <ParamSelect
          param="status"
          label="Status"
          allLabel="All tickets"
          options={[
            { value: "open", label: "Open" },
            { value: "in_progress", label: "In progress" },
            { value: "closed", label: "Closed" },
          ]}
        />
      </div>
      {rows.length ? (
        <div className="space-y-3">
          {rows.map((t) => (
            <Card key={t.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-fg">{t.subject}</p>
                <Badge tone={t.status === "open" ? "gold" : t.status === "in_progress" ? "info" : "neutral"}>{t.status.replace("_", " ")}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted">
                <Link href={`/admin/businesses/${t.business_id}`} className="hover:underline">
                  {t.business}
                </Link>{" "}
                · {t.author} {t.author_email ? `<${t.author_email}>` : ""} · {fmtDateTime(t.created_at)}
              </p>
              <p className="mt-3 whitespace-pre-wrap text-[13px] text-fg">{t.body}</p>
              <Form action={replyTicketAction} className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_160px_auto] sm:items-end">
                <input type="hidden" name="id" value={t.id} />
                <TextArea name="reply" rows={2} placeholder={t.admin_reply ? "Update your reply…" : "Write a reply…"} defaultValue={t.admin_reply ?? ""} />
                <SelectField
                  name="status"
                  defaultValue={t.status === "open" ? "in_progress" : t.status}
                  options={[
                    { value: "open", label: "Open" },
                    { value: "in_progress", label: "In progress" },
                    { value: "closed", label: "Closed" },
                  ]}
                />
                <SubmitButton size="md">Save</SubmitButton>
              </Form>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={<Inbox />} title="No tickets" />
        </Card>
      )}
    </div>
  );
}
