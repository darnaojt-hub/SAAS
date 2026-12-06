import type { Metadata } from "next";
import { toggleUserAction } from "@/actions/admin";
import { SearchBox } from "@/components/filters";
import { ActionButton } from "@/components/form";
import { Badge, Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { ROLE_LABEL, type Role } from "@/lib/constants";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { requireSuperAdmin } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireSuperAdmin();
  const q = str((await searchParams).q).slice(0, 100);
  const params: unknown[] = [];
  let where = "true";
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    where = `(u.full_name ilike $1 or u.email ilike $1)`;
  }
  const rows = await db.q<{
    id: string;
    full_name: string;
    email: string;
    platform_role: string;
    is_active: boolean;
    email_verified_at: Date | null;
    last_login_at: Date | null;
    created_at: Date;
    business: string | null;
    role: Role | null;
  }>(
    `select u.id, u.full_name, u.email, u.platform_role, u.is_active, u.email_verified_at, u.last_login_at, u.created_at,
            b.name as business, m.role
       from users u left join business_members m on m.user_id = u.id left join businesses b on b.id = m.business_id
      where ${where} order by u.created_at desc limit 500`,
    params,
  );
  return (
    <div>
      <PageHeader title="Users" description={`${rows.length} shown`} />
      <div className="mb-4">
        <SearchBox placeholder="Name or email…" />
      </div>
      <Card className="overflow-hidden">
        <Table>
          <thead>
            <tr>
              <Th>User</Th>
              <Th>Business</Th>
              <Th>Status</Th>
              <Th>Last login</Th>
              <Th>Joined</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <Td>
                  <p className="font-medium">
                    {u.full_name} {u.platform_role === "super_admin" ? <Badge tone="gold">super admin</Badge> : null}
                  </p>
                  <p className="text-xs text-muted">{u.email}</p>
                </Td>
                <Td>
                  {u.business ?? <span className="text-muted">—</span>}
                  {u.role ? <p className="text-xs text-muted">{ROLE_LABEL[u.role]}</p> : null}
                </Td>
                <Td>
                  <Badge tone={u.is_active ? "accent" : "neutral"}>{u.is_active ? "active" : "deactivated"}</Badge>
                  {!u.email_verified_at ? <p className="mt-0.5 text-xs text-muted">email unverified</p> : null}
                </Td>
                <Td className="text-muted">{u.last_login_at ? fmtDateTime(u.last_login_at) : "never"}</Td>
                <Td className="text-muted">{fmtDate(u.created_at)}</Td>
                <Td className="text-right">
                  {u.id !== admin.id ? (
                    <ActionButton action={toggleUserAction} fields={{ id: u.id }} variant="ghost" confirm={u.is_active ? `Deactivate ${u.email}?` : undefined}>
                      {u.is_active ? "Deactivate" : "Activate"}
                    </ActionButton>
                  ) : null}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
