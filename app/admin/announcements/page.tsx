import type { Metadata } from "next";
import { createAnnouncementAction, toggleAnnouncementAction } from "@/actions/admin";
import { ActionButton, Field, Form, FormError, SelectField, SubmitButton, TextArea } from "@/components/form";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Announcements" };

export default async function AdminAnnouncementsPage() {
  await requireSuperAdmin();
  const rows = await db.q<{ id: string; title: string; body: string; level: string; is_active: boolean; created_at: Date }>(
    `select id, title, body, level, is_active, created_at from announcements order by created_at desc limit 100`,
  );
  return (
    <div>
      <PageHeader title="Announcements" description="Active announcements appear as a banner in every shop workspace (latest two)." />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="All announcements" />
          {rows.length ? (
            <ul className="divide-y divide-border">
              {rows.map((a) => (
                <li key={a.id} className="flex items-start gap-4 px-5 py-4 text-[13px]">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-fg">
                      {a.title} <Badge tone={a.level === "warning" ? "warn" : "info"}>{a.level}</Badge>{" "}
                      {a.is_active ? <Badge tone="accent">live</Badge> : <Badge>hidden</Badge>}
                    </p>
                    <p className="mt-1 text-muted">{a.body}</p>
                    <p className="mt-1 text-xs text-muted">{fmtDateTime(a.created_at)}</p>
                  </div>
                  <ActionButton action={toggleAnnouncementAction} fields={{ id: a.id }}>
                    {a.is_active ? "Hide" : "Show"}
                  </ActionButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-[13px] text-muted">No announcements yet.</p>
          )}
        </Card>
        <Card>
          <CardHeader title="New announcement" />
          <Form action={createAnnouncementAction} className="space-y-4 p-5" resetOnSuccess>
            <FormError />
            <Field name="title" label="Title" required />
            <TextArea name="body" label="Message" rows={3} required />
            <SelectField
              name="level"
              label="Style"
              options={[
                { value: "info", label: "Info" },
                { value: "warning", label: "Warning" },
              ]}
            />
            <SubmitButton className="w-full">Publish</SubmitButton>
          </Form>
        </Card>
      </div>
    </div>
  );
}
