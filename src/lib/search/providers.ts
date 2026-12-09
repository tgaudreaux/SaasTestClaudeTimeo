import "server-only";
import { fetchJson } from "./http";
import {
  braveErrorMessage, contactoutErrorMessage, hunterErrorMessage, parseBrave, parseContactOut,
  parseHunterDomainSearch, parseHunterEmailFinder, parseHunterVerifier,
} from "./parse";
import { ProviderError, type Finding } from "./types";
import type { ProviderId } from "@/lib/integrations/providers";

// =========================================================== Hunter.io (API v2)
const HUNTER = "https://api.hunter.io/v2";

async function hunterGet(path: string, key: string, params: Record<string, string | number | undefined | null>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  qs.set("api_key", key);
  const res = await fetchJson(`${HUNTER}/${path}?${qs}`);
  if (res.status >= 400) throw new ProviderError(hunterErrorMessage(res.status, res.body), res.status);
  return res;
}

export async function hunterDomainSearch(key: string, q: { domain?: string | null; company?: string | null; limit?: number }) {
  const res = await hunterGet("domain-search", key, { domain: q.domain, company: q.domain ? null : q.company, limit: q.limit ?? 10 });
  return parseHunterDomainSearch(res.body);
}

export async function hunterEmailFinder(key: string, q: { domain?: string | null; company?: string | null; firstName: string; lastName: string }) {
  const res = await hunterGet("email-finder", key, {
    domain: q.domain, company: q.domain ? null : q.company, first_name: q.firstName, last_name: q.lastName,
  });
  return parseHunterEmailFinder(res.body);
}

export async function hunterVerify(key: string, email: string) {
  const res = await hunterGet("email-verifier", key, { email });
  if (res.status === 202) throw new ProviderError("Hunter.io n'a pas encore terminé la vérification : réessayez dans une minute.", 202);
  return parseHunterVerifier(res.body);
}

// =========================================================== ContactOut
const CONTACTOUT = "https://api.contactout.com";
const coHeaders = (key: string) => ({ token: key, Accept: "application/json", "Content-Type": "application/json" });

export async function contactoutByLinkedin(key: string, linkedinUrl: string) {
  const res = await fetchJson(`${CONTACTOUT}/v1/linkedin/enrich?${new URLSearchParams({ profile: linkedinUrl })}`, { headers: coHeaders(key) });
  if (res.status >= 400) throw new ProviderError(contactoutErrorMessage(res.status), res.status);
  return parseContactOut(res.body, { linkedinUrl });
}

export async function contactoutEnrich(key: string, q: { firstName: string; lastName: string; company?: string | null; domain?: string | null }) {
  const res = await fetchJson(`${CONTACTOUT}/v1/people/enrich`, {
    method: "POST",
    headers: coHeaders(key),
    body: JSON.stringify({
      full_name: `${q.firstName} ${q.lastName}`.trim(),
      ...(q.company ? { company: [q.company] } : {}),
      ...(q.domain ? { company_domain: [q.domain] } : {}),
      include: ["work_email", "phone"],
    }),
  });
  if (res.status === 404) return [];
  if (res.status >= 400) throw new ProviderError(contactoutErrorMessage(res.status), res.status);
  return parseContactOut(res.body, { firstName: q.firstName, lastName: q.lastName, companyName: q.company });
}

// =========================================================== Brave Search API
export async function braveSearch(key: string, query: string, opts: { onlyDomain?: string | null; companyName?: string | null } = {}) {
  const res = await fetchJson(`https://api.search.brave.com/res/v1/web/search?${new URLSearchParams({ q: query, count: "20" })}`, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
  });
  if (res.status >= 400) throw new ProviderError(braveErrorMessage(res.status), res.status);
  return parseBrave(res.body, opts);
}

// =========================================================== Test de connexion (aucune recherche réelle facturée)
export async function testProvider(provider: ProviderId, key: string): Promise<{ ok: boolean; message: string; meta?: Record<string, unknown> }> {
  try {
    if (provider === "hunter") {
      const res = await hunterGet("account", key, {});
      const d = (res.body as { data?: Record<string, unknown> })?.data ?? {};
      const req = (d.requests ?? {}) as Record<string, { used?: number; available?: number }>;
      const meta = { plan: d.plan_name ?? null, searches: req.searches ?? null, verifications: req.verifications ?? null, resetDate: d.reset_date ?? null };
      return { ok: true, message: `Connecté — offre ${d.plan_name ?? "inconnue"}`, meta };
    }
    if (provider === "contactout") {
      // Appel sans profil : refusé (401/403) si la clé est mauvaise, sinon rejeté pour paramètre manquant, sans consommer de crédit.
      const res = await fetchJson(`${CONTACTOUT}/v1/linkedin/enrich`, { headers: coHeaders(key) });
      if (res.status === 401 || res.status === 403) return { ok: false, message: contactoutErrorMessage(res.status) };
      if (res.status >= 500) return { ok: false, message: `ContactOut est indisponible (code ${res.status}).` };
      return { ok: true, message: "Clé reconnue par ContactOut" };
    }
    await braveSearch(key, "Prospect Flow");
    return { ok: true, message: "Connecté — la recherche web répond" };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export type ProviderCall = { provider: ProviderId; run: () => Promise<Finding[]> };
