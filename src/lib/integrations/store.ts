import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "./crypto";
import { PROVIDER_IDS, type ProviderId } from "./providers";

export type IntegrationStatus = {
  provider: ProviderId;
  configured: boolean;
  keyHint: string | null;
  status: "untested" | "ok" | "error";
  message: string | null;
  meta: Record<string, unknown>;
  checkedAt: string | null;
};

/** État des intégrations d'une entreprise — SANS jamais renvoyer la clé. */
export async function getIntegrationStatuses(orgId: string): Promise<Record<ProviderId, IntegrationStatus>> {
  const { data } = await createAdminClient()
    .from("integrations")
    .select("provider, key_hint, status, status_message, meta, last_checked_at")
    .eq("org_id", orgId);
  const out = {} as Record<ProviderId, IntegrationStatus>;
  for (const p of PROVIDER_IDS) {
    const row = data?.find((r) => r.provider === p);
    out[p] = {
      provider: p,
      configured: Boolean(row),
      keyHint: row?.key_hint ?? null,
      status: (row?.status as IntegrationStatus["status"]) ?? "untested",
      message: row?.status_message ?? null,
      meta: (row?.meta as Record<string, unknown>) ?? {},
      checkedAt: row?.last_checked_at ?? null,
    };
  }
  return out;
}

/** Clés déchiffrées des fournisseurs configurés (usage serveur uniquement). */
export async function getProviderKeys(orgId: string): Promise<Partial<Record<ProviderId, string>>> {
  const { data } = await createAdminClient().from("integrations").select("provider, secret").eq("org_id", orgId);
  const keys: Partial<Record<ProviderId, string>> = {};
  for (const row of data ?? []) {
    const plain = decryptSecret(row.secret);
    if (plain) keys[row.provider as ProviderId] = plain;
  }
  return keys;
}

export async function recordCheck(orgId: string, provider: ProviderId, ok: boolean, message: string | null, meta?: Record<string, unknown>) {
  await createAdminClient()
    .from("integrations")
    .update({ status: ok ? "ok" : "error", status_message: message?.slice(0, 500) ?? null, last_checked_at: new Date().toISOString(), ...(meta ? { meta } : {}) })
    .eq("org_id", orgId)
    .eq("provider", provider);
}
