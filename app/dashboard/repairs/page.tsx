import { Archive, Columns3, Download, List, Plus, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ParamDate, ParamSelect, SearchBox, SegmentLinks } from "@/components/filters";
import { KanbanBoard, type KanbanCard } from "@/components/kanban";
import { PriorityBadge, StatusBadge } from "@/components/status";
import { Card, EmptyState, LinkButton, PageHeader, Pagination, Table, Td, Th } from "@/components/ui";
import { KANBAN_STATUSES, REPAIR_STATUSES, STATUS_LABEL } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { fmtDate, manilaToday, peso } from "@/lib/format";
import { readRepairFilters, repairWhere } from "@/lib/repair-query";
import { BALANCE_EXPR, PAID_LATERAL } from "@/lib/sql";
import { can, requireTenant } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Repair Orders" };

const PAGE_SIZE = 25;

type Row = {
  id: string;
  ticket_number: string;
  device_brand: string;
  device_model: string;
  device_category: string;
  status: string;
  priority: string;
  customer_name: string;
  customer_phone: string | null;
  technician: string | null;
  received_at: Date;
  estimated_completion: string | null;
  balance: number;
};

export default async function RepairsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant();
  const sp = await searchParams;
  const f = readRepairFilters(sp);
  const view = str(sp.view) === "kanban" ? "kanban" : "list";
  const page = Math.max(1, Number(str(sp.page)) || 1);
  const showMoney = ctx.role !== "technician";

  const { where, params, orderBy } = repairWhere(ctx, f, { ignoreStatus: view === "kanban" });

  const data = await tenantTx(ctx.businessId, async (d) => {
    const techs = await d.q<{ id: string; full_name: string }>(
      `select u.id, u.full_name from business_members m join users u on u.id = m.user_id
        where m.business_id = $1 and m.is_active order by u.full_name`,
      [ctx.businessId],
    );
    if (view === "kanban") {
      const rows = await d.q<Row>(
        `select r.id, r.ticket_number, r.device_brand, r.device_model, r.device_category, r.status, r.priority,
                c.full_name as customer_name, c.phone as customer_phone, u.full_name as technician, r.received_at, r.estimated_completion, 0::float8 as balance
           from repair_orders r join customers c on c.id = r.customer_id left join users u on u.id = r.technician_id
          where ${where} and r.status = any($${params.length + 1}::text[])
          order by ${orderBy} limit 400`,
        [...params, KANBAN_STATUSES],
      );
      return { techs, rows, total: rows.length };
    }
    const total = await d.one<{ n: number }>(
      `select count(*)::int as n from repair_orders r join customers c on c.id = r.customer_id where ${where}`,
      params,
    );
    const rows = await d.q<Row>(
      `select r.id, r.ticket_number, r.device_brand, r.device_model, r.device_category, r.status, r.priority,
              c.full_name as customer_name, c.phone as customer_phone, u.full_name as technician, r.received_at, r.estimated_completion,
              ${BALANCE_EXPR}::float8 as balance
         from repair_orders r
         join customers c on c.id = r.customer_id
         left join users u on u.id = r.technician_id
         ${PAID_LATERAL}
        where ${where}
        order by ${orderBy}
        limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
      params,
    );
    return { techs, rows, total: total?.n ?? 0 };
  });

  const today = manilaToday();
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && k !== "page") qs.set(k, v);
  const hrefFor = (p: number) => {
    const x = new URLSearchParams(qs);
    x.set("page", String(p));
    return `/dashboard/repairs?${x}`;
  };
  const exportQs = new URLSearchParams(qs);
  exportQs.delete("view");
  const hasFilters = Boolean(f.q || f.status || f.group || f.technician || f.from || f.to);

  return (
    <div>
      <PageHeader
        title={ctx.role === "technician" ? "My Repair Jobs" : "Repair Orders"}
        description={`${data.total} ${f.archived ? "archived " : ""}order${data.total === 1 ? "" : "s"}${hasFilters ? " match your filters" : ""}`}
        actions={
          <>
            <SegmentLinks
              param="view"
              value={view}
              options={[
                { value: "list", label: <><List /> List</> },
                { value: "kanban", label: <><Columns3 /> Board</> },
              ]}
            />
            {ctx.role !== "technician" ? (
              <a href={`/api/export/repairs?${exportQs}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-fg hover:bg-bg2">
                <Download className="h-4 w-4" /> CSV
              </a>
            ) : null}
            {can.createRepairs(ctx.role) ? (
              <LinkButton href="/dashboard/repairs/new">
                <Plus /> New Repair Order
              </LinkButton>
            ) : null}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Ticket, name, phone, device, IMEI…" />
        {view === "list" ? (
          <ParamSelect param="status" label="Status" allLabel="All statuses" options={REPAIR_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        ) : null}
        {ctx.role !== "technician" ? (
          <ParamSelect
            param="technician"
            label="Technician"
            allLabel="All technicians"
            options={[{ value: "unassigned", label: "Unassigned" }, ...data.techs.map((t) => ({ value: t.id, label: t.full_name }))]}
          />
        ) : null}
        <ParamSelect
          param="sort"
          label="Sort"
          allLabel="Newest first"
          options={[
            { value: "oldest", label: "Oldest first" },
            { value: "priority", label: "Priority" },
            { value: "due", label: "Due date" },
          ]}
        />
        <ParamDate param="from" label="From" />
        <ParamDate param="to" label="To" />
        {f.group ? (
          <Link href="/dashboard/repairs" className="rounded-md border border-border px-2 py-1 text-xs text-muted hover:text-fg">
            {f.group.replace("_", " ")} ✕
          </Link>
        ) : null}
        <Link
          href={f.archived ? "/dashboard/repairs" : "/dashboard/repairs?archived=1"}
          className="ml-auto inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"
        >
          <Archive className="h-3.5 w-3.5" /> {f.archived ? "Back to active" : "Archived"}
        </Link>
      </div>

      {view === "kanban" ? (
        data.rows.length ? (
          <KanbanBoard
            columns={KANBAN_STATUSES}
            cards={data.rows.map(
              (r): KanbanCard => ({
                id: r.id,
                ticket_number: r.ticket_number,
                device: `${r.device_brand} ${r.device_model}`,
                customer: r.customer_name,
                priority: r.priority,
                technician: r.technician,
                due: r.estimated_completion ? fmtDate(r.estimated_completion) : null,
                overdue: Boolean(r.estimated_completion && r.estimated_completion < today),
                status: r.status,
              }),
            )}
          />
        ) : (
          <Card>
            <EmptyState icon={<Wrench />} title="No active repairs on the board" description="Open repairs appear here grouped by status." />
          </Card>
        )
      ) : (
        <Card className="overflow-hidden">
          {data.rows.length ? (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Ticket</Th>
                    <Th>Customer</Th>
                    <Th>Device</Th>
                    <Th>Status</Th>
                    <Th>Priority</Th>
                    {ctx.role !== "technician" ? <Th>Technician</Th> : null}
                    <Th>Received</Th>
                    <Th>Due</Th>
                    {showMoney ? <Th className="text-right">Balance</Th> : null}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => {
                    const overdue = r.estimated_completion && r.estimated_completion < today && !["ready_for_pickup", "released", "cancelled", "unrepairable"].includes(r.status);
                    return (
                      <tr key={r.id} className="group hover:bg-bg2/50">
                        <Td>
                          <Link href={`/dashboard/repairs/${r.id}`} className="font-mono text-[12.5px] font-medium text-fg group-hover:underline">
                            {r.ticket_number}
                          </Link>
                        </Td>
                        <Td>
                          <p className="font-medium">{r.customer_name}</p>
                          <p className="text-xs text-muted">{r.customer_phone ?? ""}</p>
                        </Td>
                        <Td>
                          <p>
                            {r.device_brand} {r.device_model}
                          </p>
                          <p className="text-xs text-muted">{r.device_category}</p>
                        </Td>
                        <Td>
                          <StatusBadge status={r.status} />
                        </Td>
                        <Td>
                          <PriorityBadge priority={r.priority} />
                        </Td>
                        {ctx.role !== "technician" ? <Td className="text-muted">{r.technician ?? "—"}</Td> : null}
                        <Td className="whitespace-nowrap text-muted">{fmtDate(r.received_at)}</Td>
                        <Td className={overdue ? "whitespace-nowrap text-danger" : "whitespace-nowrap text-muted"}>{fmtDate(r.estimated_completion)}</Td>
                        {showMoney ? (
                          <Td className={r.balance > 0 ? "num text-right font-medium" : "num text-right text-muted"}>{peso(r.balance)}</Td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              <Pagination page={page} pages={pages} hrefFor={hrefFor} />
            </>
          ) : (
            <EmptyState
              icon={<Wrench />}
              title={hasFilters || f.archived ? "No repairs match" : "No repair orders yet"}
              description={hasFilters ? "Try a different search or clear the filters." : "Create your first repair order to start tracking devices."}
              action={
                !hasFilters && can.createRepairs(ctx.role) && !f.archived ? (
                  <LinkButton href="/dashboard/repairs/new">
                    <Plus /> New Repair Order
                  </LinkButton>
                ) : hasFilters ? (
                  <LinkButton href="/dashboard/repairs" variant="outline">
                    Clear filters
                  </LinkButton>
                ) : null
              }
            />
          )}
        </Card>
      )}
    </div>
  );
}
