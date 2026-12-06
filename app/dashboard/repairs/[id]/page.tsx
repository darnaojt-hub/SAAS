import { ExternalLink, Pencil, Printer, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { recordPaymentAction, voidPaymentAction } from "@/actions/payments";
import { addNoteAction, archiveRepairAction, requestApprovalAction, updateStatusAction } from "@/actions/repairs";
import { CopyButton } from "@/components/client";
import { ActionButton, Checkbox, Field, Form, SelectField, SubmitButton, TextArea } from "@/components/form";
import { PriorityBadge, StatusBadge } from "@/components/status";
import { Badge, Card, CardHeader, Detail, LinkButton, PageHeader } from "@/components/ui";
import {
  PAYMENT_KIND_LABEL,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  REPAIR_STATUSES,
  STATUS_LABEL,
  type PaymentKind,
  type PaymentMethod,
  type RepairStatus,
} from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { addDays, fmtDate, fmtDateTime, manilaToday, peso, relTime } from "@/lib/format";
import { DUE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { can, requireTenant } from "@/lib/tenant";
import { trackingUrl } from "@/lib/url";

export const metadata: Metadata = { title: "Repair Order" };

type Order = {
  id: string;
  ticket_number: string;
  tracking_token: string;
  status: RepairStatus;
  priority: string;
  device_category: string;
  device_brand: string;
  device_model: string;
  serial_imei: string | null;
  reported_issue: string;
  physical_condition: string | null;
  accessories: string | null;
  initial_diagnosis: string | null;
  internal_notes: string | null;
  customer_notes: string | null;
  estimated_cost: number | null;
  final_cost: number | null;
  estimated_completion: string | null;
  received_at: Date;
  completed_at: Date | null;
  released_at: Date | null;
  warranty_days: number;
  approval_status: string;
  archived_at: Date | null;
  technician_id: string | null;
  technician: string | null;
  created_by_name: string | null;
  customer_id: string;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  due: number;
  paid: number;
};

const TECH_ALLOWED: RepairStatus[] = ["under_diagnosis", "awaiting_parts", "in_progress", "quality_testing", "ready_for_pickup", "unrepairable"];

export default async function RepairDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireTenant();
  const B = ctx.businessId;

  const data = await tenantTx(B, async (d) => {
    const order = await d.one<Order>(
      `select r.*, u.full_name as technician, cb.full_name as created_by_name,
              c.full_name as customer_name, c.phone as customer_phone, c.email as customer_email,
              ${DUE_EXPR}::float8 as due, pay.paid::float8 as paid
         from repair_orders r
         join customers c on c.id = r.customer_id
         left join users u on u.id = r.technician_id
         left join users cb on cb.id = r.created_by
         ${PAID_LATERAL}
        where r.id = $1 and r.business_id = $2`,
      [id, B],
    );
    if (!order) return null;
    const history = await d.q<{ id: string; from_status: string | null; to_status: string; note: string | null; is_customer_visible: boolean; created_at: Date; actor: string | null }>(
        `select h.id, h.from_status, h.to_status, h.note, h.is_customer_visible, h.created_at, u.full_name as actor
           from repair_status_history h left join users u on u.id = h.changed_by
          where h.repair_order_id = $1 order by h.created_at desc`,
        [id],
      );
    const notes = await d.q<{ id: string; body: string; is_customer_visible: boolean; created_at: Date; author: string | null }>(
        `select n.id, n.body, n.is_customer_visible, n.created_at, u.full_name as author
           from repair_notes n left join users u on u.id = n.author_id
          where n.repair_order_id = $1 order by n.created_at desc`,
        [id],
      );
    const payments = await d.q<{ id: string; kind: PaymentKind; method: PaymentMethod; amount: number; reference: string | null; paid_at: Date; received_by: string | null }>(
        `select p.id, p.kind, p.method, p.amount::float8 as amount, p.reference, p.paid_at, u.full_name as received_by
           from payments p left join users u on u.id = p.received_by
          where p.repair_order_id = $1 order by p.paid_at desc`,
        [id],
      );
    const approval = await d.one<{ amount: number; description: string | null; status: string; requested_at: Date; responded_at: Date | null }>(
        `select amount::float8 as amount, description, status, requested_at, responded_at
           from repair_approvals where repair_order_id = $1 and status <> 'withdrawn' order by requested_at desc limit 1`,
        [id],
      );
    return { order, history, notes, payments, approval };
  });

  if (!data) notFound();
  const { order: o, history, notes, payments, approval } = data;
  if (ctx.role === "technician" && o.technician_id !== ctx.user.id) notFound();

  const url = await trackingUrl(o.tracking_token);
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#09090B", light: "#FFFFFF" } });
  const balance = Math.max(o.due - o.paid, 0);
  const isTech = ctx.role === "technician";
  const statusOptions = REPAIR_STATUSES.filter((s) => s !== "awaiting_approval" && (!isTech || TECH_ALLOWED.includes(s) || s === o.status));
  const releasedYmd = o.released_at ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(o.released_at) : null;
  const warrantyEnd = releasedYmd && o.warranty_days > 0 ? addDays(releasedYmd, o.warranty_days) : null;
  const warrantyActive = warrantyEnd ? warrantyEnd >= manilaToday() : false;
  const closed = ["released", "cancelled"].includes(o.status);

  return (
    <div>
      <PageHeader
        back={{ href: "/dashboard/repairs", label: "Repair Orders" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono">{o.ticket_number}</span>
            <StatusBadge status={o.status} />
            <PriorityBadge priority={o.priority} />
            {o.archived_at ? <Badge>Archived</Badge> : null}
          </span>
        }
        description={`${o.device_brand} ${o.device_model} · received ${fmtDateTime(o.received_at)}${o.created_by_name ? ` by ${o.created_by_name}` : ""}`}
        actions={
          <>
            <div className="flex overflow-hidden rounded-lg border border-border text-sm">
              <span className="flex items-center gap-1.5 border-r border-border bg-bg2 px-3 text-muted">
                <Printer className="h-4 w-4" /> Print
              </span>
              {[
                ["a4", "A4"],
                ["80", "80mm"],
                ["58", "58mm"],
              ].map(([k, l]) => (
                <a key={k} href={`/print/repair/${o.id}?size=${k}`} target="_blank" rel="noopener" className="px-3 py-1.5 font-medium text-fg hover:bg-bg2">
                  {l}
                </a>
              ))}
            </div>
            {can.editRepairDetails(ctx.role) ? (
              <LinkButton href={`/dashboard/repairs/${o.id}/edit`} variant="outline">
                <Pencil /> Edit
              </LinkButton>
            ) : null}
            {can.archiveRepairs(ctx.role) ? (
              <ActionButton
                action={archiveRepairAction}
                fields={{ id: o.id, archive: o.archived_at ? "0" : "1" }}
                variant="ghost"
                size="md"
                confirm={o.archived_at ? undefined : "Archive this repair order? It will be hidden from active lists."}
              >
                {o.archived_at ? "Restore" : "Archive"}
              </ActionButton>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Device & problem" />
            <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
              <Detail label="Device">{`${o.device_brand} ${o.device_model}`}</Detail>
              <Detail label="Category">{o.device_category}</Detail>
              <Detail label="Serial / IMEI">{o.serial_imei ? <span className="font-mono text-[13px]">{o.serial_imei}</span> : "—"}</Detail>
              <Detail label="Assigned technician">{o.technician ?? "Unassigned"}</Detail>
              <Detail label="Physical condition">{o.physical_condition ?? "—"}</Detail>
              <Detail label="Included accessories">{o.accessories ?? "—"}</Detail>
              <div className="sm:col-span-2">
                <Detail label="Reported issue">{o.reported_issue}</Detail>
              </div>
              <div className="sm:col-span-2">
                <Detail label="Initial diagnosis">{o.initial_diagnosis ?? "—"}</Detail>
              </div>
              <Detail label="Estimated completion">{fmtDate(o.estimated_completion)}</Detail>
              <Detail label="Completed">{o.completed_at ? fmtDateTime(o.completed_at) : "—"}</Detail>
              {o.internal_notes ? (
                <div className="rounded-lg border border-border bg-bg2 p-3 sm:col-span-2">
                  <Detail label="Internal notes">{o.internal_notes}</Detail>
                </div>
              ) : null}
              {o.customer_notes ? (
                <div className="rounded-lg border border-accent/20 bg-accent/5 p-3 sm:col-span-2">
                  <Detail label="Customer-visible notes">{o.customer_notes}</Detail>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Update status" description="Every change is recorded in the activity history." />
            <Form action={updateStatusAction.bind(null, o.id)} className="grid gap-4 p-5 sm:grid-cols-[220px_1fr]" resetOnSuccess>
              <SelectField
                name="status"
                label="New status"
                defaultValue={o.status}
                options={statusOptions.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
              />
              <Field name="note" label="Note (optional)" placeholder="e.g. Replaced battery, testing charging now" />
              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                <Checkbox name="customer_visible" defaultChecked label="Show this update on the customer tracking page" />
                <SubmitButton size="sm">Update status</SubmitButton>
              </div>
            </Form>
          </Card>

          {!closed ? (
            <Card>
              <CardHeader
                title="Customer approval"
                description="Send an estimate to the tracking page. The customer can approve or decline it online."
                action={
                  approval ? (
                    <Badge tone={approval.status === "approved" ? "accent" : approval.status === "declined" ? "danger" : "gold"}>
                      {approval.status === "pending" ? "Waiting for customer" : approval.status === "approved" ? "Approved" : "Declined"}
                    </Badge>
                  ) : null
                }
              />
              {approval ? (
                <div className="border-b border-border px-5 py-3 text-[13px]">
                  <p className="text-fg">
                    <span className="num font-medium">{peso(approval.amount)}</span> — {approval.description}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Requested {relTime(approval.requested_at)}
                    {approval.responded_at ? ` · customer responded ${relTime(approval.responded_at)}` : ""}
                  </p>
                </div>
              ) : null}
              <Form action={requestApprovalAction.bind(null, o.id)} className="grid gap-4 p-5 sm:grid-cols-[180px_1fr_auto] sm:items-end" resetOnSuccess>
                <Field name="amount" type="number" step="0.01" min={0} inputMode="decimal" label="Estimate (₱)" defaultValue={o.estimated_cost ?? ""} />
                <Field name="description" label="What needs to be done" placeholder="Replace LCD assembly and battery" />
                <SubmitButton variant="gold" size="md">
                  {approval?.status === "pending" ? "Resend" : "Request approval"}
                </SubmitButton>
              </Form>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Notes & updates" description="Internal notes stay private. Customer updates appear on the tracking page." />
            <Form action={addNoteAction.bind(null, o.id)} className="space-y-3 border-b border-border p-5" resetOnSuccess>
              <TextArea name="body" rows={2} placeholder="Add a diagnosis note or progress update…" />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Checkbox name="customer_visible" label="Visible to customer" />
                <SubmitButton size="sm" variant="secondary">
                  Add note
                </SubmitButton>
              </div>
            </Form>
            {notes.length ? (
              <ul className="divide-y divide-border">
                {notes.map((n) => (
                  <li key={n.id} className="px-5 py-3 text-[13px]">
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <span className="font-medium text-fg">{n.author ?? "Team"}</span>
                      <span>{relTime(n.created_at)}</span>
                      {n.is_customer_visible ? <Badge tone="accent">Customer-visible</Badge> : <Badge>Internal</Badge>}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-fg">{n.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-center text-[13px] text-muted">No notes yet.</p>
            )}
          </Card>

          <Card>
            <CardHeader title="Activity history" />
            <ol className="relative space-y-0 p-5">
              {history.map((h, i) => (
                <li key={h.id} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < history.length - 1 ? <span className="absolute left-[5px] top-4 h-full w-px bg-border" /> : null}
                  <span className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 ${i === 0 ? "border-accent bg-accent/30" : "border-border bg-card"}`} />
                  <div className="min-w-0 flex-1 text-[13px]">
                    <p className="text-fg">
                      {h.from_status ? (
                        <>
                          <span className="text-muted">{STATUS_LABEL[h.from_status as RepairStatus] ?? h.from_status}</span> →{" "}
                        </>
                      ) : null}
                      <span className="font-medium">{STATUS_LABEL[h.to_status as RepairStatus] ?? h.to_status}</span>
                      {!h.is_customer_visible ? <span className="ml-2 text-xs text-muted">(internal)</span> : null}
                    </p>
                    {h.note ? <p className="mt-0.5 text-muted">{h.note}</p> : null}
                    <p className="mt-0.5 text-xs text-muted">
                      {fmtDateTime(h.created_at)}
                      {h.actor ? ` · ${h.actor}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Customer"
              action={
                !isTech ? (
                  <Link href={`/dashboard/customers/${o.customer_id}`} className="text-[13px] text-muted hover:text-fg">
                    Profile
                  </Link>
                ) : null
              }
            />
            <dl className="space-y-3 p-5">
              <Detail label="Name">{o.customer_name}</Detail>
              <Detail label="Contact number">{o.customer_phone ? <a href={`tel:${o.customer_phone}`} className="hover:underline">{o.customer_phone}</a> : "—"}</Detail>
              <Detail label="Email">{o.customer_email ?? "—"}</Detail>
            </dl>
          </Card>

          {!isTech ? (
            <Card>
              <CardHeader title="Payments" />
              <dl className="space-y-2 p-5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Estimated cost</dt>
                  <dd className="num">{o.estimated_cost !== null ? peso(o.estimated_cost) : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Final cost</dt>
                  <dd className="num">{o.final_cost !== null ? peso(o.final_cost) : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Amount paid</dt>
                  <dd className="num">{peso(o.paid)}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-2">
                  <dt className="font-medium text-fg">Remaining balance</dt>
                  <dd className={balance > 0 ? "num font-semibold text-fg" : "num font-semibold text-accent"}>{peso(balance)}</dd>
                </div>
              </dl>
              {payments.length ? (
                <ul className="divide-y divide-border border-t border-border">
                  {payments.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-[13px]">
                      <div className="min-w-0 flex-1">
                        <p className="text-fg">
                          {PAYMENT_KIND_LABEL[p.kind]} · {PAYMENT_METHOD_LABEL[p.method]}
                          {p.reference ? <span className="text-muted"> · {p.reference}</span> : null}
                        </p>
                        <p className="text-xs text-muted">
                          {fmtDateTime(p.paid_at)}
                          {p.received_by ? ` · ${p.received_by}` : ""}
                        </p>
                      </div>
                      <span className={p.kind === "refund" ? "num font-medium text-danger" : "num font-medium"}>
                        {p.kind === "refund" ? "−" : ""}
                        {peso(p.amount)}
                      </span>
                      {ctx.role === "owner" ? (
                        <ActionButton action={voidPaymentAction} fields={{ id: p.id }} variant="ghost" size="sm" confirm="Void this payment? This cannot be undone.">
                          Void
                        </ActionButton>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {can.recordPayments(ctx.role) ? (
                <Form action={recordPaymentAction} className="grid grid-cols-2 gap-3 border-t border-border p-5" resetOnSuccess>
                  <input type="hidden" name="repair_order_id" value={o.id} />
                  <SelectField
                    name="kind"
                    label="Type"
                    options={[
                      { value: "payment", label: "Payment" },
                      { value: "deposit", label: "Deposit" },
                      { value: "refund", label: "Refund" },
                    ]}
                    defaultValue={balance > 0 ? "payment" : "deposit"}
                  />
                  <SelectField name="method" label="Method" options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
                  <Field name="amount" type="number" step="0.01" min={0} inputMode="decimal" label="Amount" defaultValue={balance > 0 ? balance.toFixed(2) : ""} />
                  <Field name="reference" label="Reference no." placeholder="GCash ref" />
                  <SubmitButton className="col-span-2" size="sm">
                    Record payment
                  </SubmitButton>
                </Form>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Customer tracking" description="Share this link or let the customer scan the QR code." />
            <div className="flex flex-col items-center gap-4 p-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt={`QR code for ${o.ticket_number}`} width={160} height={160} className="rounded-lg border border-border bg-white p-1.5" />
              <p className="w-full break-all rounded-lg border border-border bg-bg2 px-3 py-2 font-mono text-[11.5px] text-muted">{url}</p>
              <div className="flex gap-2">
                <CopyButton value={url} label="Copy link" />
                <a href={url} target="_blank" rel="noopener" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-medium text-fg hover:bg-bg2">
                  <ExternalLink className="h-4 w-4" /> Open
                </a>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Warranty" />
            <div className="flex items-start gap-3 p-5 text-[13px]">
              <ShieldCheck className={warrantyActive ? "h-5 w-5 text-accent" : "h-5 w-5 text-muted"} />
              <div>
                {o.warranty_days === 0 ? (
                  <p className="text-muted">No warranty on this repair.</p>
                ) : warrantyEnd ? (
                  <>
                    <p className="font-medium text-fg">{warrantyActive ? "Active" : "Expired"}</p>
                    <p className="text-muted">
                      {o.warranty_days} days · {fmtDate(releasedYmd)} → {fmtDate(warrantyEnd)}
                    </p>
                  </>
                ) : (
                  <p className="text-muted">{o.warranty_days}-day warranty starts when the device is released.</p>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
