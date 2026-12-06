import { Activity, Building2, CreditCard, Hourglass, TrendingUp, UserPlus, Users, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/tenant";
import { fmtDate, peso } from "@/lib/format";

export const metadata: Metadata = { title: "Platform Overview" };

// Effective subscription state, computed from dates (demo workspace excluded).
const EFFECTIVE = `
  select b.id, b.created_at, s.status, s.billing_cycle, p.code, p.name, p.price_monthly, p.price_annual,
         case when s.status = 'trialing' and s.trial_ends_at > now() then 'trialing'
              when s.status = 'active' and s.current_period_end > now() then 'active'
              when s.status = 'cancelled' then 'cancelled'
              else 'expired' end as eff,
         coalesce(s.current_period_end, s.trial_ends_at) as ends_at, s.cancelled_at
    from businesses b
    left join subscriptions s on s.business_id = b.id
    left join subscription_plans p on p.id = s.plan_id
   where not b.is_demo`;

export default async function AdminOverview() {
  await requireSuperAdmin();
  const [m, byPlan, recent] = await Promise.all([
    db.one<{
      businesses: number;
      active: number;
      trials: number;
      expired: number;
      cancelled: number;
      mrr: number;
      new30: number;
      expiring7: number;
      pending: number;
      orders: number;
      orders30: number;
      users: number;
      customers: number;
    }>(
      `with e as (${EFFECTIVE})
       select count(*)::int as businesses,
              count(*) filter (where eff = 'active')::int as active,
              count(*) filter (where eff = 'trialing')::int as trials,
              count(*) filter (where eff = 'expired')::int as expired,
              count(*) filter (where eff = 'cancelled' and cancelled_at > now() - interval '30 days')::int as cancelled,
              coalesce(sum(case when eff = 'active' then case when billing_cycle = 'annual' then price_annual / 12 else price_monthly end end), 0)::float8 as mrr,
              count(*) filter (where created_at > now() - interval '30 days')::int as new30,
              count(*) filter (where eff in ('active','trialing') and ends_at < now() + interval '7 days')::int as expiring7,
              (select count(*) from subscription_payments where status = 'pending')::int as pending,
              (select count(*) from repair_orders r join businesses b on b.id = r.business_id where not b.is_demo)::int as orders,
              (select count(*) from repair_orders r join businesses b on b.id = r.business_id where not b.is_demo and r.created_at > now() - interval '30 days')::int as orders30,
              (select count(*) from users where email not like '%@demo.fixtrack.invalid')::int as users,
              (select count(*) from customers c join businesses b on b.id = c.business_id where not b.is_demo)::int as customers
         from e`,
    ),
    db.q<{ name: string; eff: string; n: number }>(
      `with e as (${EFFECTIVE}) select coalesce(name, 'No plan') as name, eff, count(*)::int as n from e group by 1, 2 order by 1, 2`,
    ),
    db.q<{ id: string; name: string; slug: string; created_at: Date; eff: string; plan: string | null; orders: number }>(
      `with e as (${EFFECTIVE})
       select b.id, b.name, b.slug, b.created_at, e.eff, e.name as plan,
              (select count(*) from repair_orders r where r.business_id = b.id)::int as orders
         from businesses b join e on e.id = b.id order by b.created_at desc limit 8`,
    ),
  ]);
  const x = m ?? { businesses: 0, active: 0, trials: 0, expired: 0, cancelled: 0, mrr: 0, new30: 0, expiring7: 0, pending: 0, orders: 0, orders30: 0, users: 0, customers: 0 };

  return (
    <div className="space-y-6">
      <PageHeader title="Platform Overview" description="Live figures from all registered businesses (demo workspace excluded)." />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Registered businesses" value={x.businesses} icon={<Building2 />} href="/admin/businesses" />
        <StatCard label="Active subscriptions" value={x.active} icon={<CreditCard />} tone="accent" />
        <StatCard label="Trial accounts" value={x.trials} icon={<Hourglass />} tone="gold" />
        <StatCard label="Expired subscriptions" value={x.expired} icon={<XCircle />} tone="danger" />
        <StatCard label="Monthly recurring revenue" value={peso(x.mrr)} hint="Annual plans counted ÷ 12" icon={<TrendingUp />} tone="accent" />
        <StatCard label="Annual recurring revenue" value={peso(x.mrr * 12)} icon={<TrendingUp />} />
        <StatCard label="New registrations" value={x.new30} hint="Last 30 days" icon={<UserPlus />} />
        <StatCard label="Cancellations" value={x.cancelled} hint="Last 30 days" icon={<XCircle />} />
        <StatCard label="Pending payment verifications" value={x.pending} icon={<CreditCard />} tone={x.pending ? "warn" : undefined} href="/admin/payments" />
        <StatCard label="Repair orders" value={x.orders} hint={`${x.orders30} in the last 30 days`} icon={<Activity />} />
        <StatCard label="Users" value={x.users} icon={<Users />} href="/admin/users" />
        <StatCard label="Customers tracked" value={x.customers} hint={`${x.expiring7} plan${x.expiring7 === 1 ? "" : "s"} expiring within 7 days`} icon={<Users />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader title="Newest businesses" action={<Link href="/admin/businesses" className="text-[13px] text-muted hover:text-fg">View all</Link>} />
          {recent.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>Business</Th>
                  <Th>Plan</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Repairs</Th>
                  <Th>Registered</Th>
                </tr>
              </thead>
              <tbody>
                {recent.map((b) => (
                  <tr key={b.id} className="hover:bg-bg2/50">
                    <Td>
                      <Link href={`/admin/businesses/${b.id}`} className="font-medium hover:underline">
                        {b.name}
                      </Link>
                      <p className="text-xs text-muted">/shop/{b.slug}</p>
                    </Td>
                    <Td>{b.plan ?? "—"}</Td>
                    <Td>
                      <Badge tone={b.eff === "active" ? "accent" : b.eff === "trialing" ? "gold" : "danger"}>{b.eff}</Badge>
                    </Td>
                    <Td className="num text-right">{b.orders}</Td>
                    <Td className="text-muted">{fmtDate(b.created_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState icon={<Building2 />} title="No businesses yet" description="Registrations will appear here." />
          )}
        </Card>
        <Card>
          <CardHeader title="Subscriptions by plan" />
          {byPlan.length ? (
            <ul className="divide-y divide-border">
              {byPlan.map((r) => (
                <li key={`${r.name}-${r.eff}`} className="flex items-center justify-between px-5 py-2.5 text-[13px]">
                  <span>
                    {r.name} <span className="text-muted">· {r.eff}</span>
                  </span>
                  <span className="num font-medium">{r.n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-[13px] text-muted">No subscriptions yet.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
