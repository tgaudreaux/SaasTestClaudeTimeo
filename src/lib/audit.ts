import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Enregistre une action importante dans le journal d'activité. */
export async function audit(entry: {
  orgId: string | null;
  userId: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}) {
  const { error } = await createAdminClient().from("audit_logs").insert({
    org_id: entry.orgId,
    user_id: entry.userId,
    action: entry.action,
    entity: entry.entity ?? null,
    entity_id: entry.entityId ?? null,
    metadata: entry.metadata ?? {},
  });
  if (error) console.error("[audit] échec d'écriture", error.message);
}
