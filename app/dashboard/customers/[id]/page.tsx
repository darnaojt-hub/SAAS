import { Pencil, Plus, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveCustomerAction } from "@/actions/customers";
import { ActionButton } from "@/components/form";
import { StatusBadge } from "@/components/status";
import { Badge, Card, CardHeader, Detail, EmptyState, LinkButton, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { tenantTx } from "@/lib/db";
import { addDays, fmtDate, manilaToday, peso } from "@/lib/format";
import { BALANCE_EXPR, DUE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { requireTenant } from "@/lib/tenant";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireTenant(["owner", "staff"]);
  const data = await tenantTx(ctx.businessId, async (d) => {
    const c = await d.one<{
      id: string;
      full_name: string;
      phone: string | null;
      email: string | null;
      address: string | null;
      notes: string | null;
      archived_at: Date | null;
      created_at: Date;
    }>(`select id, full_name, phone, email, address, notes, archived_at, created_at from customers where id = $1 and business_id = $2`, [id, ctx.businessId]);
    if (!c) return null;
    const repairs = await d.q<{
      id: string;
      ticket_number: string;
      device_brand: string;
      device_model: string;
      status: string;
      received_at: Date;
      released_at: Date | null;
      warranty_days: number;
      due: number;
      paid: number;
      balance: number;
    }>(
      `select r.id, r.ticket_number, r.device_brand, r.device_model, r.status, r.received_at, r.released_at, r.warranty_days,
              ${DUE_EXPR}::float8 as due, pay.paid::float8 as paid, ${BALANCE_EXPR}::float8 as balance
         from repair_orders r ${PAID_LATERAL}
        where r.customer_id = $1 and r.business_id = $2
        order by r.received_at desc`,
      [id, ctx.businessId],
    );
    return { c, repairs };
  });
  if (!data) notFound();
  const { c, repairs } = data;
  const totalPaid = repairs.reduce((a, r) => a + r.paid, 0);
  const outstanding = repairs.reduce((a, r) => a + r.balance, 0);
  const today = manilaToday();
  const warranties = repairs
    .filter((r) => r.released_at && r.warranty_days > 0)
    .map((r) => {
      const start = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(r.released_at!);
      const end = addDays(start, r.warranty_days);
      return { ...r, start, end, active: end >= today };
    });

  return (
    <div>
      <PageHeader
        back={{ href: "/dashboard/customers", label: "Customers" }}
        title={
          <span className="flex items-center gap-3">
            {c.full_name} {c.archived_at ? <Badge>Archived</Badge> : null}
          </span>
        }
        description={`Customer since ${fmtDate(c.created_at)}`}
        actions={
          <>
            <LinkButton href={`/dashboard/repairs/new?customer=${c.id}`}>
              <Plus /> New repair
            </LinkButton>
            <LinkButton href={`/dashboard/customers/${c.id}/edit`} variant="outline">
              <Pencil /> Edit
            </LinkButton>
            {ctx.role === "owner" ? (
              <ActionButton action={archiveCustomerAction} fields={{ id: c.id, archive: c.archived_at ? "0" : "1" }} variant="ghost" size="md">
                {c.archived_at ? "Restore" : "Archive"}
              </ActionButton>
            ) : null}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Repairs" value={repairs.length} />
        <StatCard label="Total transactions" value={peso(totalPaid)} />
        <StatCard label="Outstanding balance" value={peso(outstanding)} tone={outstanding > 0 ? "danger" : undefined} />
        <StatCard label="Active warranties" value={warranties.filter((w) => w.active).length} tone="accent" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card className="overflow-hidden">
            <CardHeader title="Repair history" />
            {repairs.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Ticket</Th>
                    <Th>Device</Th>
                    <Th>Status</Th>
                    <Th>Received</Th>
                    <Th className="text-right">Amount</Th>
                    <Th className="text-right">Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  {repairs.map((r) => (
                    <tr key={r.id} className="hover:bg-bg2/50">
                      <Td>
                        <Link href={`/dashboard/repairs/${r.id}`} className="font-mono text-[12.5px] hover:underline">
                          {r.ticket_number}
                        </Link>
                      </Td>
                      <Td>
                        {r.device_brand} {r.device_model}
                      </Td>
                      <Td>
                        <StatusBadge status={r.status} />
                      </Td>
                      <Td className="text-muted">{fmtDate(r.received_at)}</Td>
                      <Td className="num text-right">{peso(r.due)}</Td>
                      <Td className={r.balance > 0 ? "num text-right font-medium" : "num text-right text-muted"}>{peso(r.balance)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No repairs yet" action={<LinkButton href={`/dashboard/repairs/new?customer=${c.id}`} size="sm">Create a repair order</LinkButton>} />
            )}
          </Card>

          <Card>
            <CardHeader title="Warranty history" />
            {warranties.length ? (
              <ul className="divide-y divide-border">
                {warranties.map((w) => (
                  <li key={w.id} className="flex items-center gap-3 px-5 py-3 text-[13px]">
                    <ShieldCheck className={w.active ? "h-4 w-4 text-accent" : "h-4 w-4 text-muted"} />
                    <div className="min-w-0 flex-1">
                      <p className="text-fg">
                        {w.device_brand} {w.device_model} · <span className="font-mono text-xs">{w.ticket_number}</span>
                      </p>
                      <p className="text-xs text-muted">
                        {fmtDate(w.start)} → {fmtDate(w.end)} ({w.warranty_days} days)
                      </p>
                    </div>
                    <Badge tone={w.active ? "accent" : "neutral"}>{w.active ? "Active" : "Expired"}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-center text-[13px] text-muted">No warranties yet.</p>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Contact" />
          <dl className="space-y-3 p-5">
            <Detail label="Contact number">{c.phone ? <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a> : "—"}</Detail>
            <Detail label="Email">{c.email ?? "—"}</Detail>
            <Detail label="Address">{c.address ?? "—"}</Detail>
            <Detail label="Notes">{c.notes ? <span className="whitespace-pre-wrap">{c.notes}</span> : "—"}</Detail>
          </dl>
        </Card>
      </div>
    </div>
  );
}
