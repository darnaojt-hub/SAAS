import { HardHat } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RangeFilter } from "@/components/filters";
import { Card, EmptyState, LinkButton, PageHeader, Table, Td, Th } from "@/components/ui";
import { ROLE_LABEL, type Role } from "@/lib/constants";
import { tenantTx } from "@/lib/db";
import { parseRange } from "@/lib/range";
import { requireTenant } from "@/lib/tenant";
import type { SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Technicians" };

const OPEN = `('received','under_diagnosis','awaiting_approval','awaiting_parts','in_progress','quality_testing')`;

export default async function TechniciansPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const ctx = await requireTenant(["owner", "staff"]);
  const range = parseRange(await searchParams, "30d");
  const rows = await tenantTx(ctx.businessId, (d) =>
    d.q<{ id: string; full_name: string; role: Role; is_active: boolean; active: number; overdue: number; ready: number; completed: number; avg_days: number | null }>(
      `select u.id, u.full_name, m.role, m.is_active,
              count(r.id) filter (where r.status in ${OPEN})::int as active,
              count(r.id) filter (where r.status in ${OPEN} and r.estimated_completion < (now() at time zone 'Asia/Manila')::date)::int as overdue,
              count(r.id) filter (where r.status = 'ready_for_pickup')::int as ready,
              count(r.id) filter (where r.completed_at >= ($2::date::timestamp at time zone 'Asia/Manila')
                                    and r.completed_at < (($3::date + 1)::timestamp at time zone 'Asia/Manila'))::int as completed,
              (avg(extract(epoch from (r.completed_at - r.received_at)) / 86400)
                 filter (where r.completed_at >= ($2::date::timestamp at time zone 'Asia/Manila')
                           and r.completed_at < (($3::date + 1)::timestamp at time zone 'Asia/Manila')))::float8 as avg_days
         from business_members m
         join users u on u.id = m.user_id
         left join repair_orders r on r.technician_id = u.id and r.business_id = m.business_id and r.archived_at is null
        where m.business_id = $1
        group by u.id, u.full_name, m.role, m.is_active
        having m.role = 'technician' or count(r.id) > 0
        order by m.is_active desc, active desc, u.full_name`,
      [ctx.businessId, range.from, range.to],
    ),
  );

  return (
    <div>
      <PageHeader
        title="Technicians"
        description="Workload and turnaround for everyone who handles repairs."
        actions={ctx.role === "owner" ? <LinkButton href="/dashboard/team" variant="outline">Manage team</LinkButton> : null}
      />
      <div className="mb-4">
        <RangeFilter value={range.key} from={range.from} to={range.to} />
      </div>
      <Card className="overflow-hidden">
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Technician</Th>
                <Th className="text-right">Active jobs</Th>
                <Th className="text-right">Overdue</Th>
                <Th className="text-right">Ready for pickup</Th>
                <Th className="text-right">Completed ({range.label})</Th>
                <Th className="text-right">Avg. turnaround</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="hover:bg-bg2/50">
                  <Td>
                    <Link href={`/dashboard/repairs?technician=${t.id}`} className="font-medium hover:underline">
                      {t.full_name}
                    </Link>
                    <p className="text-xs text-muted">
                      {ROLE_LABEL[t.role]}
                      {!t.is_active ? " · deactivated" : ""}
                    </p>
                  </Td>
                  <Td className="num text-right">{t.active}</Td>
                  <Td className={t.overdue ? "num text-right text-danger" : "num text-right text-muted"}>{t.overdue}</Td>
                  <Td className="num text-right">{t.ready}</Td>
                  <Td className="num text-right font-medium">{t.completed}</Td>
                  <Td className="num text-right text-muted">{t.avg_days !== null ? `${t.avg_days.toFixed(1)} days` : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            icon={<HardHat />}
            title="No technicians yet"
            description="Add technicians from Team Members, then assign them to repair orders."
            action={ctx.role === "owner" ? <LinkButton href="/dashboard/team" size="sm">Add a technician</LinkButton> : null}
          />
        )}
      </Card>
    </div>
  );
}
