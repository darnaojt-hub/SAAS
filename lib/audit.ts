import { clientIp } from "@/lib/auth";
import type { Db } from "@/lib/db";

export async function audit(
  d: Db,
  e: {
    businessId: string | null;
    actorId: string | null;
    action: string;
    entityType?: string;
    entityId?: string | null;
    details?: Record<string, unknown>;
  },
) {
  await d.q(
    `insert into audit_logs (business_id, actor_id, action, entity_type, entity_id, details, ip)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [e.businessId, e.actorId, e.action, e.entityType ?? null, e.entityId ?? null, JSON.stringify(e.details ?? {}), await clientIp()],
  );
}
