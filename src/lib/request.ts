import "server-only";
import { headers } from "next/headers";

/** Adresse IP du visiteur (derrière Vercel ou un proxy : x-forwarded-for). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}
