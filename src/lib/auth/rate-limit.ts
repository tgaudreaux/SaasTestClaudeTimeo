import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const MAX_FAILURES_PER_EMAIL = 5;
export const MAX_FAILURES_PER_IP = 20;
export const WINDOW_MINUTES = 15;

/** Indique si les tentatives de connexion sont temporairement bloquées. */
export async function isLoginBlocked(email: string, ip: string | null): Promise<boolean> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();

  const byEmail = await admin
    .from("login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("email", email)
    .eq("success", false)
    .gte("created_at", since);
  if ((byEmail.count ?? 0) >= MAX_FAILURES_PER_EMAIL) return true;

  if (ip) {
    const byIp = await admin
      .from("login_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip", ip)
      .eq("success", false)
      .gte("created_at", since);
    if ((byIp.count ?? 0) >= MAX_FAILURES_PER_IP) return true;
  }
  return false;
}

export async function recordLoginAttempt(email: string, ip: string | null, success: boolean) {
  const admin = createAdminClient();
  await admin.from("login_attempts").insert({ email, ip, success });
  // Une connexion réussie remet le compteur de l'adresse à zéro.
  if (success) {
    await admin.from("login_attempts").delete().eq("email", email).eq("success", false);
  }
}
