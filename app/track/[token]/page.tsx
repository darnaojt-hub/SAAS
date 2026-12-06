import { CheckCircle2, Circle, Clock, Mail, MapPin, Phone, ShieldCheck, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { respondApprovalAction } from "@/actions/tracking";
import { ThemeToggle } from "@/components/client";
import { Form, FormError, FormSuccess, SubmitButton } from "@/components/form";
import { LogoMark } from "@/components/logo";
import { StatusBadge } from "@/components/status";
import { clientIp } from "@/lib/auth";
import { STATUS_LABEL, TRACK_STEPS, type RepairStatus } from "@/lib/constants";
import { db } from "@/lib/db";
import { addDays, fmtDate, fmtDateTime, manilaToday, peso } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { DUE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Track your repair", robots: { index: false, follow: false } };

type Track = {
  id: string;
  ticket_number: string;
  status: RepairStatus;
  device_category: string;
  device_brand: string;
  device_model: string;
  received_at: Date;
  estimated_completion: string | null;
  completed_at: Date | null;
  released_at: Date | null;
  estimated_cost: number | null;
  final_cost: number | null;
  approval_status: string;
  warranty_days: number;
  customer_notes: string | null;
  due: number;
  paid: number;
  shop_name: string;
  logo_data: string | null;
  address: string | null;
  contact_number: string | null;
  shop_email: string | null;
  operating_hours: string | null;
  is_demo: boolean;
  warranty_policy: string | null;
};

const STEP_INDEX: Record<string, number> = {
  received: 0,
  under_diagnosis: 1,
  awaiting_approval: 1,
  awaiting_parts: 2,
  in_progress: 2,
  quality_testing: 3,
  ready_for_pickup: 4,
  released: 5,
};

export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-z0-9]{8,32}$/.test(token)) notFound();
  const ip = (await clientIp()) ?? "unknown";
  if (!rateLimit(`track:${ip}`, 120, 10 * 60_000)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6 text-center text-sm text-muted">
        Too many requests. Please wait a few minutes and try again.
      </div>
    );
  }

  // Token-scoped read: only safe, customer-facing columns are selected.
  const t = await db.one<Track>(
    `select r.id, r.ticket_number, r.status, r.device_category, r.device_brand, r.device_model, r.received_at, r.estimated_completion,
            r.completed_at, r.released_at, r.estimated_cost::float8 as estimated_cost, r.final_cost::float8 as final_cost,
            r.approval_status, r.warranty_days, r.customer_notes,
            ${DUE_EXPR}::float8 as due, pay.paid::float8 as paid,
            b.name as shop_name, b.logo_data, b.address, b.contact_number, b.email as shop_email, b.operating_hours, b.is_demo,
            s.warranty_policy
       from repair_orders r
       join businesses b on b.id = r.business_id
       join business_settings s on s.business_id = r.business_id
       ${PAID_LATERAL}
      where r.tracking_token = $1 and r.archived_at is null`,
    [token],
  );
  if (!t) notFound();

  const [timeline, approval] = await Promise.all([
    db.q<{ id: string; kind: "status" | "note"; label: string; note: string | null; at: Date }>(
      `select id, 'status' as kind, to_status as label, note, created_at as at
         from repair_status_history where repair_order_id = $1 and is_customer_visible
       union all
       select id, 'note' as kind, 'update' as label, body as note, created_at as at
         from repair_notes where repair_order_id = $1 and is_customer_visible
       order by at desc limit 50`,
      [t.id],
    ),
    db.one<{ amount: number; description: string | null; status: string; requested_at: Date }>(
      `select amount::float8 as amount, description, status, requested_at from repair_approvals
        where repair_order_id = $1 and status <> 'withdrawn' order by requested_at desc limit 1`,
      [t.id],
    ),
  ]);

  const balance = Math.max(t.due - t.paid, 0);
  const stepIdx = STEP_INDEX[t.status] ?? -1;
  const terminal = t.status === "cancelled" || t.status === "unrepairable";
  const releasedYmd = t.released_at ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(t.released_at) : null;
  const warrantyEnd = releasedYmd && t.warranty_days > 0 ? addDays(releasedYmd, t.warranty_days) : null;
  const warrantyActive = Boolean(warrantyEnd && warrantyEnd >= manilaToday());
  const approvedCost = t.final_cost ?? (t.approval_status === "approved" ? t.estimated_cost : null);

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-border bg-bg2/60">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-4">
          {t.logo_data ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.logo_data} alt="" className="h-10 w-10 rounded-lg border border-border bg-white object-contain" />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-sm font-semibold text-gold">
              {t.shop_name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-fg">{t.shop_name}</p>
            <p className="text-xs text-muted">Repair tracking</p>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-5 py-6">
        {t.is_demo ? (
          <p className="rounded-lg border border-gold/30 bg-gold/10 px-3 py-2 text-center text-xs text-fg">This is a demo tracking page with sample data.</p>
        ) : null}

        <section className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-muted">Reference number</p>
              <p className="font-mono text-lg font-semibold text-fg">{t.ticket_number}</p>
            </div>
            <StatusBadge status={t.status} />
          </div>
          <p className="mt-4 text-base font-medium text-fg">
            {t.device_brand} {t.device_model}
          </p>
          <p className="text-[13px] text-muted">{t.device_category}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
            <div>
              <dt className="text-xs text-muted">Date received</dt>
              <dd className="text-fg">{fmtDate(t.received_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t.status === "released" ? "Released" : "Estimated completion"}</dt>
              <dd className="text-fg">{t.status === "released" ? fmtDate(t.released_at) : fmtDate(t.estimated_completion)}</dd>
            </div>
          </dl>

          {!terminal ? (
            <ol className="mt-6 grid grid-cols-6 gap-1" aria-label="Repair progress">
              {TRACK_STEPS.map((s, i) => {
                const done = i <= stepIdx;
                return (
                  <li key={s.key} aria-current={i === stepIdx ? "step" : undefined} className="flex flex-col items-center gap-1.5 text-center">
                    <span className={cn("h-1.5 w-full rounded-full", done ? "bg-accent" : "bg-border")} />
                    <span className={cn("text-[10.5px] leading-tight", done ? "text-fg" : "text-muted")}>{s.label}</span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-5 flex items-center gap-2 rounded-lg border border-border bg-bg2 px-3 py-2 text-[13px] text-muted">
              <XCircle className="h-4 w-4" /> This repair was marked {STATUS_LABEL[t.status].toLowerCase()}. Please contact the shop.
            </p>
          )}
          {t.status === "ready_for_pickup" ? (
            <p className="mt-5 rounded-lg border border-accent/25 bg-accent/10 px-3 py-2 text-[13px] text-fg">
              Your device is ready! Visit the shop during operating hours to claim it.
            </p>
          ) : null}
        </section>

        {approval && approval.status === "pending" ? (
          <section className="card border-gold/40 p-5">
            <p className="text-sm font-semibold text-fg">Your approval is needed</p>
            <p className="mt-1 text-[13px] text-muted">{approval.description}</p>
            <p className="num mt-3 text-2xl font-semibold text-fg">{peso(approval.amount)}</p>
            <Form action={respondApprovalAction.bind(null, token)} className="mt-4 space-y-3" successToast={false}>
              <FormError />
              <FormSuccess />
              <div className="grid grid-cols-2 gap-2">
                <SubmitButton name="decision" value="approve" pendingText="Sending…">
                  Approve
                </SubmitButton>
                <SubmitButton name="decision" value="decline" variant="outline" pendingText="Sending…">
                  Decline
                </SubmitButton>
              </div>
            </Form>
          </section>
        ) : approval ? (
          <p className="rounded-lg border border-border bg-bg2 px-4 py-3 text-[13px] text-muted">
            You {approval.status} the estimate of <span className="num text-fg">{peso(approval.amount)}</span>.
          </p>
        ) : null}

        <section className="card p-5">
          <p className="text-sm font-semibold text-fg">Payment summary</p>
          <dl className="mt-3 space-y-2 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-muted">{approvedCost !== null ? "Approved repair cost" : "Estimated repair cost"}</dt>
              <dd className="num text-fg">{approvedCost !== null ? peso(approvedCost) : t.estimated_cost !== null ? peso(t.estimated_cost) : "To be advised"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Amount paid</dt>
              <dd className="num text-fg">{peso(t.paid)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-sm">
              <dt className="font-medium text-fg">Remaining balance</dt>
              <dd className={cn("num font-semibold", balance > 0 ? "text-fg" : "text-accent")}>{peso(balance)}</dd>
            </div>
          </dl>
        </section>

        {t.customer_notes ? (
          <section className="card p-5">
            <p className="text-sm font-semibold text-fg">Notes from the shop</p>
            <p className="mt-2 whitespace-pre-wrap text-[13px] text-muted">{t.customer_notes}</p>
          </section>
        ) : null}

        <section className="card p-5">
          <p className="text-sm font-semibold text-fg">Progress updates</p>
          <ol className="mt-4 space-y-4">
            {timeline.map((e, i) => (
              <li key={e.id} className="flex gap-3 text-[13px]">
                {i === 0 ? (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                ) : e.kind === "note" ? (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                )}
                <div className="min-w-0">
                  <p className="font-medium text-fg">{e.kind === "note" ? "Technician update" : STATUS_LABEL[e.label as RepairStatus] ?? e.label}</p>
                  {e.note ? <p className="mt-0.5 whitespace-pre-wrap text-muted">{e.note}</p> : null}
                  <p className="mt-0.5 text-xs text-muted">{fmtDateTime(e.at)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="card p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-fg">
            <ShieldCheck className={cn("h-4 w-4", warrantyActive ? "text-accent" : "text-muted")} /> Warranty
          </p>
          <div className="mt-2 text-[13px] text-muted">
            {t.warranty_days === 0 ? (
              <p>No warranty applies to this repair.</p>
            ) : warrantyEnd ? (
              <p>
                <span className={warrantyActive ? "font-medium text-accent" : "font-medium text-fg"}>{warrantyActive ? "Active" : "Expired"}</span> ·{" "}
                {t.warranty_days}-day warranty, valid until {fmtDate(warrantyEnd)}.
              </p>
            ) : (
              <p>{t.warranty_days}-day warranty begins when you claim your device.</p>
            )}
            {t.warranty_policy && t.warranty_days > 0 ? <p className="mt-2 whitespace-pre-wrap text-xs">{t.warranty_policy}</p> : null}
          </div>
        </section>

        <section className="card p-5">
          <p className="text-sm font-semibold text-fg">Contact the shop</p>
          <ul className="mt-3 space-y-2 text-[13px]">
            {t.contact_number ? (
              <li>
                <a href={`tel:${t.contact_number.replace(/[^0-9+]/g, "")}`} className="flex items-center gap-2 text-fg hover:underline">
                  <Phone className="h-4 w-4 text-muted" /> {t.contact_number}
                </a>
              </li>
            ) : null}
            {t.shop_email ? (
              <li>
                <a href={`mailto:${t.shop_email}?subject=${encodeURIComponent(`Repair ${t.ticket_number}`)}`} className="flex items-center gap-2 text-fg hover:underline">
                  <Mail className="h-4 w-4 text-muted" /> {t.shop_email}
                </a>
              </li>
            ) : null}
            {t.address ? (
              <li className="flex items-start gap-2 text-fg">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" /> {t.address}
              </li>
            ) : null}
            {t.operating_hours ? (
              <li className="flex items-center gap-2 text-muted">
                <Clock className="h-4 w-4" /> {t.operating_hours}
              </li>
            ) : null}
          </ul>
        </section>

        <p className="flex items-center justify-center gap-1.5 pb-6 pt-2 text-xs text-muted">
          <LogoMark className="h-4 w-4" /> Powered by FixTrack
        </p>
      </main>
    </div>
  );
}
