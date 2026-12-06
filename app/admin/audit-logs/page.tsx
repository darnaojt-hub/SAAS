import type { Metadata } from "next";
import { SearchBox } from "@/components/filters";
import { Card, PageHeader, Pagination, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";
import { fmtDateTime } from "@/lib/format";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit Logs" };
const PAGE_SIZE = 50;

export default async function AuditLogsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = str(sp.q).slice(0, 80);
  const page = Math.max(1, Number(str(sp.page)) || 1);
  const like = q ? `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
  const [rows, total] = await Promise.all([
    db.q<{ id: string; action: string; entity_type: string | null; details: Record<string, unknown>; ip: string | null; created_at: Date; actor: string | null; business: string | null }>(
      `select a.id, a.action, a.entity_type, a.details, a.ip, a.created_at, u.email as actor, b.name as business
         from audit_logs a left join users u on u.id = a.actor_id left join businesses b on b.id = a.business_id
        where ($1::text is null or a.action ilike $1 or u.email ilike $1 or b.name ilike $1)
        order by a.created_at desc limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
      [like],
    ),
    db.one<{ n: number }>(
      `select count(*)::int as n from audit_logs a left join users u on u.id = a.actor_id left join businesses b on b.id = a.business_id
        where ($1::text is null or a.action ilike $1 or u.email ilike $1 or b.name ilike $1)`,
      [like],
    ),
  ]);
  const pages = Math.max(1, Math.ceil((total?.n ?? 0) / PAGE_SIZE));
  return (
    <div>
      <PageHeader title="Audit Logs" description="Security-relevant and administrative actions across the platform." />
      <div className="mb-4">
        <SearchBox placeholder="Action, user email or business…" />
      </div>
      <Card className="overflow-hidden">
        <Table>
          <thead>
            <tr>
              <Th>Time</Th>
              <Th>Action</Th>
              <Th>Actor</Th>
              <Th>Business</Th>
              <Th>Details</Th>
              <Th>IP</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.created_at)}</Td>
                <Td className="font-mono text-xs">{r.action}</Td>
                <Td className="text-xs">{r.actor ?? <span className="text-muted">public / system</span>}</Td>
                <Td className="text-xs">{r.business ?? "—"}</Td>
                <Td className="max-w-[280px] truncate font-mono text-[11px] text-muted">{Object.keys(r.details ?? {}).length ? JSON.stringify(r.details) : ""}</Td>
                <Td className="text-xs text-muted">{r.ip ?? ""}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pages={pages} hrefFor={(p) => `/admin/audit-logs?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`} />
      </Card>
    </div>
  );
}
