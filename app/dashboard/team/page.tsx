import type { Metadata } from "next";
import { addMemberAction, updateMemberAction } from "@/actions/workspace";
import { ActionButton, Field, Form, FormError, SelectField, SubmitButton } from "@/components/form";
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { ROLE_LABEL, type Role } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { requireTenant } from "@/lib/tenant";

export const metadata: Metadata = { title: "Team Members" };

export default async function TeamPage() {
  const ctx = await requireTenant(["owner"]);
  const members = await tenantTx(ctx.businessId, (d) =>
    d.q<{ user_id: string; full_name: string; email: string; role: Role; is_active: boolean; created_at: Date }>(
      `select m.user_id, u.full_name, u.email, m.role, m.is_active, m.created_at
         from business_members m join users u on u.id = m.user_id
        where m.business_id = $1 order by (m.role = 'owner') desc, m.is_active desc, u.full_name`,
      [ctx.businessId],
    ),
  );
  const active = members.filter((m) => m.is_active).length;
  const atLimit = active >= ctx.ent.maxUsers;

  return (
    <div>
      <PageHeader title="Team Members" description={`${active} of ${ctx.ent.maxUsers} user account${ctx.ent.maxUsers === 1 ? "" : "s"} on the ${ctx.ent.planName} plan`} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th>Status</Th>
                <Th>Added</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.user_id}>
                  <Td>
                    <p className="font-medium">{m.full_name}</p>
                    <p className="text-xs text-muted">{m.email}</p>
                  </Td>
                  <Td>
                    {m.role === "owner" ? (
                      <Badge tone="gold">Owner</Badge>
                    ) : (
                      <Form action={updateMemberAction} className="flex items-center gap-1.5">
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <input type="hidden" name="op" value="role" />
                        <select name="role" defaultValue={m.role} className="field h-8 w-auto py-1 pr-7 text-[13px]" aria-label="Role">
                          <option value="staff">{ROLE_LABEL.staff}</option>
                          <option value="technician">{ROLE_LABEL.technician}</option>
                        </select>
                        <SubmitButton variant="ghost" size="sm" pendingText="…">
                          Save
                        </SubmitButton>
                      </Form>
                    )}
                  </Td>
                  <Td>{m.is_active ? <Badge tone="accent">Active</Badge> : <Badge>Deactivated</Badge>}</Td>
                  <Td className="text-muted">{fmtDate(m.created_at)}</Td>
                  <Td className="text-right">
                    {m.role !== "owner" ? (
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <Form action={updateMemberAction} className="flex items-center gap-1">
                          <input type="hidden" name="user_id" value={m.user_id} />
                          <input type="hidden" name="op" value="password" />
                          <input name="password" type="text" placeholder="New temp password" aria-label="New temporary password" className="field h-8 w-36 py-1 text-[13px]" />
                          <SubmitButton variant="ghost" size="sm" pendingText="…">
                            Reset
                          </SubmitButton>
                        </Form>
                        <ActionButton
                          action={updateMemberAction}
                          fields={{ user_id: m.user_id, op: "toggle" }}
                          variant="ghost"
                          confirm={m.is_active ? `Deactivate ${m.full_name}? They'll be signed out immediately.` : undefined}
                        >
                          {m.is_active ? "Deactivate" : "Reactivate"}
                        </ActionButton>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">You</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Add team member" description="Create a login for a technician or front-desk staff." />
          {atLimit ? (
            <p className="p-5 text-[13px] text-muted">
              You&apos;ve reached the {ctx.ent.maxUsers}-user limit of your plan. Upgrade or deactivate someone to add more.
            </p>
          ) : (
            <Form action={addMemberAction} className="space-y-4 p-5" resetOnSuccess>
              <FormError />
              <Field name="full_name" label="Full name" required />
              <Field name="email" type="email" label="Email (used to log in)" required autoComplete="off" />
              <SelectField
                name="role"
                label="Role"
                options={[
                  { value: "technician", label: "Technician — sees assigned repairs" },
                  { value: "staff", label: "Front desk — repairs, customers, payments" },
                ]}
              />
              <Field name="password" type="text" label="Temporary password" hint="Share it with them; they can change it in Settings." required autoComplete="off" />
              <SubmitButton className="w-full">Add member</SubmitButton>
            </Form>
          )}
        </Card>
      </div>
    </div>
  );
}
