import { Building2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { setBusinessStatusAction } from "@/actions/admin";
import { ParamSelect, SearchBox } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { Badge, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";
import { fmtDate } from "@/lib/format";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Businesses" };

export default async function AdminBusinessesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = str(sp.q).slice(0, 100);
  const status = str(sp.status);
  const params: unknown[] = [];
  const where: string[] = ["true"];
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    where.push(`(b.name ilike $${params.length} or b.slug ilike $${params.length} or b.email ilike $${params.length} or b.owner_name ilike $${params.length})`);
  }
  if (status === "suspended") where.push("b.status = 'suspended'");
  if (status === "demo") where.push("b.is_demo");

  const rows = await db.q<{
    id: string;
    name: string;
    slug: string;
    owner_name: string;
    email: string | null;
    status: string;
    is_demo: boolean;
    created_at: Date;
    plan: string | null;
    eff: string;
    ends_at: Date | null;
    members: number;
    orders: number;
  }>(
    `select b.id, b.name, b.slug, b.owner_name, b.email, b.status, b.is_demo, b.created_at, p.name as plan,
            case when s.status = 'trialing' and s.trial_ends_at > now() then 'trialing'
                 when s.status = 'active' and s.current_period_end > now() then 'active'
                 when s.status = 'cancelled' then 'cancelled' else 'expired' end as eff,
            coalesce(s.current_period_end, s.trial_ends_at) as ends_at,
            (select count(*) from business_members m where m.business_id = b.id and m.is_active)::int as members,
            (select count(*) from repair_orders r where r.business_id = b.id)::int as orders
       from businesses b
       left join subscriptions s on s.business_id = b.id
       left join subscription_plans p on p.id = s.plan_id
      where ${where.join(" and ")}
      order by b.created_at desc limit 500`,
    params,
  );

  return (
    <div>
      <PageHeader title="Businesses" description={`${rows.length} shown`} />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox placeholder="Name, slug, owner or email…" />
        <ParamSelect
          param="status"
          label="Status"
          allLabel="All businesses"
          options={[
            { value: "suspended", label: "Suspended" },
            { value: "demo", label: "Demo" },
          ]}
        />
      </div>
      <Card className="overflow-hidden">
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Business</Th>
                <Th>Owner</Th>
                <Th>Plan</Th>
                <Th>Subscription</Th>
                <Th className="text-right">Users</Th>
                <Th className="text-right">Repairs</Th>
                <Th>Registered</Th>
                <Th className="text-right">Account</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="hover:bg-bg2/50">
                  <Td>
                    <Link href={`/admin/businesses/${b.id}`} className="font-medium hover:underline">
                      {b.name}
                    </Link>
                    <p className="text-xs text-muted">
                      /shop/{b.slug} {b.is_demo ? <Badge tone="gold">demo</Badge> : null}
                    </p>
                  </Td>
                  <Td>
                    <p>{b.owner_name}</p>
                    <p className="text-xs text-muted">{b.email}</p>
                  </Td>
                  <Td>{b.plan ?? "—"}</Td>
                  <Td>
                    <Badge tone={b.eff === "active" ? "accent" : b.eff === "trialing" ? "gold" : "danger"}>{b.eff}</Badge>
                    <p className="mt-0.5 text-xs text-muted">{b.ends_at ? `until ${fmtDate(b.ends_at)}` : ""}</p>
                  </Td>
                  <Td className="num text-right">{b.members}</Td>
                  <Td className="num text-right">{b.orders}</Td>
                  <Td className="text-muted">{fmtDate(b.created_at)}</Td>
                  <Td className="text-right">
                    {b.status === "suspended" ? (
                      <ActionButton action={setBusinessStatusAction} fields={{ id: b.id, status: "active" }} variant="outline">
                        Activate
                      </ActionButton>
                    ) : (
                      <ActionButton
                        action={setBusinessStatusAction}
                        fields={{ id: b.id, status: "suspended" }}
                        variant="ghost"
                        confirm={`Suspend ${b.name}? Their team will lose access until reactivated.`}
                      >
                        Suspend
                      </ActionButton>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState icon={<Building2 />} title="No businesses found" />
        )}
      </Card>
    </div>
  );
}
