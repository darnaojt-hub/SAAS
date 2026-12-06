import { IN_PROGRESS_STATUSES, OPEN_STATUSES, PENDING_STATUSES, REPAIR_STATUSES, type RepairStatus } from "@/lib/constants";
import { isYmd } from "@/lib/format";
import type { TenantCtx } from "@/lib/tenant";
import { str, type SearchParams } from "@/lib/utils";

export type RepairFilters = {
  q: string;
  status: string;
  group: string;
  technician: string;
  from: string;
  to: string;
  sort: string;
  archived: boolean;
};

export function readRepairFilters(sp: SearchParams): RepairFilters {
  return {
    q: str(sp.q).slice(0, 100),
    status: str(sp.status),
    group: str(sp.group),
    technician: str(sp.technician),
    from: str(sp.from),
    to: str(sp.to),
    sort: str(sp.sort) || "newest",
    archived: str(sp.archived) === "1",
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Builds a parameterized WHERE clause for repair_orders `r` joined with customers `c`. */
export function repairWhere(ctx: TenantCtx, f: RepairFilters, opts: { ignoreStatus?: boolean } = {}) {
  const params: unknown[] = [ctx.businessId];
  const where: string[] = ["r.business_id = $1"];
  const add = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };

  where.push(f.archived ? "r.archived_at is not null" : "r.archived_at is null");
  if (ctx.role === "technician") where.push(`r.technician_id = ${add(ctx.user.id)}`);

  if (f.q) {
    const p = add(`%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    const digits = f.q.replace(/\D/g, "");
    const dp = digits.length >= 4 ? add(`%${digits}%`) : null;
    where.push(
      `(r.ticket_number ilike ${p} or c.full_name ilike ${p} or r.device_brand ilike ${p} or r.device_model ilike ${p}
        or r.serial_imei ilike ${p} or c.email ilike ${p}${dp ? ` or regexp_replace(coalesce(c.phone,''), '\\D', '', 'g') like ${dp}` : ""})`,
    );
  }
  if (!opts.ignoreStatus) {
    if (f.status && REPAIR_STATUSES.includes(f.status as RepairStatus)) where.push(`r.status = ${add(f.status)}`);
    const groups: Record<string, readonly string[]> = {
      pending: PENDING_STATUSES,
      in_progress: IN_PROGRESS_STATUSES,
      open: OPEN_STATUSES,
      closed: ["released", "cancelled", "unrepairable"],
    };
    if (groups[f.group]) where.push(`r.status = any(${add(groups[f.group])}::text[])`);
  }
  if (f.technician === "unassigned") where.push("r.technician_id is null");
  else if (UUID_RE.test(f.technician)) where.push(`r.technician_id = ${add(f.technician)}`);
  if (isYmd(f.from)) where.push(`r.received_at >= (${add(f.from)}::date::timestamp at time zone 'Asia/Manila')`);
  if (isYmd(f.to)) where.push(`r.received_at < ((${add(f.to)}::date + 1)::timestamp at time zone 'Asia/Manila')`);

  const orderBy =
    {
      newest: "r.received_at desc",
      oldest: "r.received_at asc",
      priority: "case r.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end, r.received_at asc",
      due: "r.estimated_completion asc nulls last, r.received_at asc",
    }[f.sort] ?? "r.received_at desc";

  return { where: where.join(" and "), params, orderBy };
}
