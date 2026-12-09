import "server-only";
import { ProviderError } from "./types";

/** Appel HTTP JSON avec délai maximal ; ne journalise jamais les en-têtes (clés). */
export async function fetchJson(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(init.timeoutMs ?? 20_000) });
  } catch (e) {
    const name = (e as Error).name;
    throw new ProviderError(name === "TimeoutError" ? "Le fournisseur n'a pas répondu à temps." : "Impossible de joindre le fournisseur.");
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 300) };
  }
  return { status: res.status, body };
}

export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
