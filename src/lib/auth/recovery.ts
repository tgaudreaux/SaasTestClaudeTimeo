import "server-only";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** Vrai si la session vient d'un lien de réinitialisation reçu par e-mail (moins de 15 min). */
export async function isRecoverySession(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const amr = (data?.claims?.amr ?? []) as { method: string; timestamp: number }[];
  await io(); // valeur dépendant de l'heure : calculée à chaque requête
  const now = Date.now() / 1000;
  return amr.some((a) => (a.method === "recovery" || a.method === "otp") && now - a.timestamp < 15 * 60);
}
