import { NextResponse, type NextRequest } from "next/server";
import { PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL, STATUS_LABEL, type PaymentKind, type PaymentMethod, type RepairStatus } from "@/lib/constants";
import { toCsv } from "@/lib/csv";
import { tenantTx } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { parseRange } from "@/lib/range";
import { readRepairFilters, repairWhere } from "@/lib/repair-query";
import { BALANCE_EXPR, DUE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { getOptionalTenant } from "@/lib/tenant";
import type { SearchParams } from "@/lib/utils";

export const dynamic = "force-dynamic";

function csvResponse(name: string, body: string) {
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const ctx = await getOptionalTenant();
  if (!ctx) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (ctx.business.status === "suspended") return NextResponse.json({ error: "suspended" }, { status: 403 });
  if (ctx.role === "technician") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const sp: SearchParams = Object.fromEntries(req.nextUrl.searchParams.entries());
  const stamp = new Date().toISOString().slice(0, 10);
  const B = ctx.businessId;

  if (kind === "repairs") {
    const { where, params: p, orderBy } = repairWhere(ctx, readRepairFilters(sp));
    const rows = await tenantTx(B, (d) =>
      d.q<Record<string, string | number | null | Date>>(
        `select r.ticket_number, r.received_at, c.full_name as customer, c.phone, c.email, r.device_category, r.device_brand, r.device_model,
                r.serial_imei, r.reported_issue, r.status, r.priority, u.full_name as technician, r.estimated_cost::float8 as estimated_cost,
                r.final_cost::float8 as final_cost, pay.paid::float8 as paid, ${BALANCE_EXPR}::float8 as balance, r.estimated_completion,
                r.completed_at, r.released_at, r.warranty_days
           from repair_orders r join customers c on c.id = r.customer_id left join users u on u.id = r.technician_id ${PAID_LATERAL}
          where ${where} order by ${orderBy} limit 20000`,
        p,
      ),
    );
    return csvResponse(
      `repairs-${stamp}.csv`,
      toCsv(
        ["Ticket", "Received", "Customer", "Phone", "Email", "Category", "Brand", "Model", "Serial/IMEI", "Issue", "Status", "Priority", "Technician", "Estimated cost", "Final cost", "Paid", "Balance", "Est. completion", "Completed", "Released", "Warranty days"],
        rows.map((r) => [
          r.ticket_number as string, fmtDateTime(r.received_at as Date), r.customer as string, r.phone as string, r.email as string,
          r.device_category as string, r.device_brand as string, r.device_model as string, r.serial_imei as string, r.reported_issue as string,
          STATUS_LABEL[r.status as RepairStatus], r.priority as string, r.technician as string, r.estimated_cost as number, r.final_cost as number,
          r.paid as number, r.balance as number, r.estimated_completion as string, r.completed_at ? fmtDateTime(r.completed_at as Date) : "",
          r.released_at ? fmtDateTime(r.released_at as Date) : "", r.warranty_days as number,
        ]),
      ),
    );
  }

  if (kind === "customers") {
    const rows = await tenantTx(B, (d) =>
      d.q<{ full_name: string; phone: string | null; email: string | null; address: string | null; repairs: number; paid: number; balance: number; created_at: Date }>(
        `select c.full_name, c.phone, c.email, c.address, count(st.id)::int as repairs,
                coalesce(sum(st.paid), 0)::float8 as paid, coalesce(sum(st.balance), 0)::float8 as balance, c.created_at
           from customers c
           left join lateral (select r.id, pay.paid, ${BALANCE_EXPR} as balance from repair_orders r ${PAID_LATERAL}
                               where r.customer_id = c.id and r.archived_at is null) st on true
          where c.business_id = $1 and c.archived_at is null
          group by c.id order by c.full_name limit 50000`,
        [B],
      ),
    );
    return csvResponse(
      `customers-${stamp}.csv`,
      toCsv(
        ["Name", "Phone", "Email", "Address", "Repairs", "Total paid", "Outstanding", "Customer since"],
        rows.map((r) => [r.full_name, r.phone, r.email, r.address, r.repairs, r.paid, r.balance, fmtDate(r.created_at)]),
      ),
    );
  }

  const range = parseRange(sp, "30d");
  const inRange = `p.paid_at >= ($2::date::timestamp at time zone 'Asia/Manila') and p.paid_at < (($3::date + 1)::timestamp at time zone 'Asia/Manila')`;

  if (kind === "payments") {
    const rows = await tenantTx(B, (d) =>
      d.q<{ paid_at: Date; ticket_number: string | null; customer: string | null; kind: PaymentKind; method: PaymentMethod; amount: number; reference: string | null; received_by: string | null }>(
        `select p.paid_at, r.ticket_number, c.full_name as customer, p.kind, p.method, p.amount::float8 as amount, p.reference, u.full_name as received_by
           from payments p left join repair_orders r on r.id = p.repair_order_id left join customers c on c.id = p.customer_id
           left join users u on u.id = p.received_by
          where p.business_id = $1 and ${inRange} order by p.paid_at desc limit 50000`,
        [B, range.from, range.to],
      ),
    );
    return csvResponse(
      `transactions-${range.from}-to-${range.to}.csv`,
      toCsv(
        ["Date", "Ticket", "Customer", "Type", "Method", "Amount", "Reference", "Received by"],
        rows.map((r) => [fmtDateTime(r.paid_at), r.ticket_number, r.customer, PAYMENT_KIND_LABEL[r.kind], PAYMENT_METHOD_LABEL[r.method], r.kind === "refund" ? -r.amount : r.amount, r.reference, r.received_by]),
      ),
    );
  }

  if (ctx.role !== "owner") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  if (kind === "expenses") {
    const rows = await tenantTx(B, (d) =>
      d.q<{ spent_on: string; category: string; description: string | null; amount: number }>(
        `select spent_on, category, description, amount::float8 as amount from expenses
          where business_id = $1 and spent_on between $2::date and $3::date order by spent_on desc limit 50000`,
        [B, range.from, range.to],
      ),
    );
    return csvResponse(`expenses-${range.from}-to-${range.to}.csv`, toCsv(["Date", "Category", "Description", "Amount"], rows.map((r) => [r.spent_on, r.category, r.description, r.amount])));
  }

  if (kind === "sales") {
    const group = ["day", "week", "month"].includes(String(sp.group)) ? String(sp.group) : "day";
    const rows = await tenantTx(B, (d) =>
      d.q<{ period: string; n: number; collected: number; refunds: number }>(
        `select to_char(date_trunc('${group}', (p.paid_at at time zone 'Asia/Manila')), 'YYYY-MM-DD') as period, count(*)::int as n,
                coalesce(sum(p.amount) filter (where p.kind <> 'refund'), 0)::float8 as collected,
                coalesce(sum(p.amount) filter (where p.kind = 'refund'), 0)::float8 as refunds
           from payments p where p.business_id = $1 and ${inRange} group by 1 order by 1`,
        [B, range.from, range.to],
      ),
    );
    return csvResponse(
      `sales-${group}-${range.from}-to-${range.to}.csv`,
      toCsv(["Period", "Transactions", "Collected", "Refunds", "Net"], rows.map((r) => [r.period, r.n, r.collected, r.refunds, r.collected - r.refunds])),
    );
  }

  if (kind === "outstanding") {
    const rows = await tenantTx(B, (d) =>
      d.q<{ ticket_number: string; customer: string; phone: string | null; status: RepairStatus; received_at: Date; due: number; paid: number; balance: number }>(
        `select r.ticket_number, c.full_name as customer, c.phone, r.status, r.received_at, ${DUE_EXPR}::float8 as due, pay.paid::float8 as paid,
                ${BALANCE_EXPR}::float8 as balance
           from repair_orders r join customers c on c.id = r.customer_id ${PAID_LATERAL}
          where r.business_id = $1 and r.archived_at is null and r.status <> 'cancelled' and ${BALANCE_EXPR} > 0
          order by r.received_at limit 50000`,
        [B],
      ),
    );
    return csvResponse(
      `outstanding-balances-${stamp}.csv`,
      toCsv(["Ticket", "Customer", "Phone", "Status", "Received", "Amount due", "Paid", "Balance"], rows.map((r) => [r.ticket_number, r.customer, r.phone, STATUS_LABEL[r.status], fmtDate(r.received_at), r.due, r.paid, r.balance])),
    );
  }

  return NextResponse.json({ error: "unknown export" }, { status: 404 });
}
