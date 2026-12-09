/**
 * Conversion des réponses des fournisseurs en résultats normalisés (fonctions pures, testées).
 * Aucune adresse n'est jamais déduite d'un modèle : on ne garde que ce que le fournisseur renvoie.
 */
import type { VerificationStatus } from "@/lib/crm/constants";
import { extractDomain, normalizeEmail, normalizeLinkedin, normalizePhone } from "@/lib/crm/normalize";
import type { Finding } from "./types";

const s = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// ---------------------------------------------------------------- Hunter.io
/** Statut Hunter → statut Prospect Flow. « Vérifié » reste réservé à une confirmation humaine. */
export function hunterStatus(status: unknown): VerificationStatus {
  switch (status) {
    case "valid": return "provider_valid";
    case "invalid":
    case "disposable": return "invalid";
    case "accept_all":
    case "webmail":
    case "unknown": return "uncertain";
    default: return "unverified";
  }
}

function hunterSources(list: unknown) {
  const urls = arr(list).map((x) => s(obj(x).uri)).filter((u): u is string => Boolean(u));
  return urls.length
    ? urls.slice(0, 5).map((url) => ({ provider: "hunter" as const, label: "Hunter.io", url }))
    : [{ provider: "hunter" as const, label: "Hunter.io" }];
}

export function parseHunterDomainSearch(body: unknown): { findings: Finding[]; organization: string | null; domain: string | null } {
  const data = obj(obj(body).data);
  const domain = s(data.domain);
  const organization = s(data.organization);
  const findings: Finding[] = [];
  for (const raw of arr(data.emails)) {
    const e = obj(raw);
    const email = normalizeEmail(s(e.value) ?? "");
    if (!email) continue;
    const linkedin = s(e.linkedin);
    const common = {
      firstName: s(e.first_name), lastName: s(e.last_name), position: s(e.position),
      companyName: organization, domain,
      linkedinUrl: linkedin ? normalizeLinkedin(linkedin.startsWith("http") ? linkedin : `https://www.linkedin.com/in/${linkedin}`) : null,
    };
    findings.push({
      kind: "email", value: email, ...common,
      verification: hunterStatus(obj(e.verification).status),
      confidence: n(e.confidence),
      sources: hunterSources(e.sources),
    });
    const phone = normalizePhone(s(e.phone_number) ?? "");
    if (phone) findings.push({ kind: "phone", value: phone, ...common, verification: "unverified", confidence: null, sources: [{ provider: "hunter", label: "Hunter.io" }] });
  }
  return { findings, organization, domain };
}

export function parseHunterEmailFinder(body: unknown): Finding[] {
  const d = obj(obj(body).data);
  const email = normalizeEmail(s(d.email) ?? "");
  if (!email) return [];
  const linkedin = s(d.linkedin_url);
  return [{
    kind: "email", value: email,
    firstName: s(d.first_name), lastName: s(d.last_name), position: s(d.position),
    companyName: s(d.company), domain: s(d.domain),
    linkedinUrl: linkedin ? normalizeLinkedin(linkedin) : null,
    verification: hunterStatus(obj(d.verification).status),
    confidence: n(d.score),
    sources: hunterSources(d.sources),
  }];
}

export function parseHunterVerifier(body: unknown): { status: VerificationStatus; detail: string | null; score: number | null } {
  const d = obj(obj(body).data);
  return { status: hunterStatus(d.status), detail: s(d.result), score: n(d.score) };
}

export function hunterErrorMessage(status: number, body: unknown): string {
  const first = obj(arr(obj(body).errors)[0]);
  const details = s(first.details);
  if (status === 401) return "Clé API Hunter.io refusée (invalide ou révoquée).";
  if (status === 429) return "Limite de requêtes ou de crédits Hunter.io atteinte.";
  if (status === 451) return "Hunter.io refuse de traiter cette personne (demande de non-traitement).";
  return details ? `Hunter.io : ${details}` : `Hunter.io a répondu avec une erreur (code ${status}).`;
}

// ---------------------------------------------------------------- ContactOut
function contactoutStrings(v: unknown): string[] {
  return arr(v)
    .map((x) => (typeof x === "string" ? x : s(obj(x).email) ?? s(obj(x).value) ?? s(obj(x).number)))
    .filter((x): x is string => Boolean(x));
}

/**
 * Réponse ContactOut (profil LinkedIn ou enrichissement) → résultats.
 * Les adresses PERSONNELLES sont volontairement ignorées (prospection B2B, RGPD).
 */
export function parseContactOut(body: unknown, fallback: { firstName?: string | null; lastName?: string | null; companyName?: string | null; linkedinUrl?: string | null } = {}): Finding[] {
  const p = obj(obj(body).profile);
  if (!Object.keys(p).length) return [];
  const fullName = s(p.full_name) ?? s(p.name);
  const [first, ...rest] = (fullName ?? "").split(" ");
  const company = obj(p.company);
  const linkedin = s(p.url) ?? s(p.linkedin_url) ?? fallback.linkedinUrl ?? null;
  const common = {
    firstName: s(p.first_name) ?? (fullName ? first : fallback.firstName ?? null),
    lastName: s(p.last_name) ?? (fullName ? rest.join(" ") || null : fallback.lastName ?? null),
    position: s(p.headline) ?? s(p.job_title) ?? s(company.title),
    companyName: s(company.name) ?? (typeof p.company === "string" ? (p.company as string) : null) ?? fallback.companyName ?? null,
    domain: s(company.domain) ?? null,
    linkedinUrl: linkedin ? normalizeLinkedin(linkedin) : null,
  };
  const personal = new Set(contactoutStrings(p.personal_email).map((e) => e.toLowerCase()));
  const statusMap = obj(p.work_email_status);
  const emails = new Set([...contactoutStrings(p.work_email), ...contactoutStrings(p.email)].map((e) => normalizeEmail(e)).filter((e): e is string => Boolean(e) && !personal.has(e!)));
  const source = { provider: "contactout" as const, label: "ContactOut", url: common.linkedinUrl };
  const findings: Finding[] = [...emails].map((email) => ({
    kind: "email" as const, value: email, ...common,
    domain: common.domain ?? extractDomain(email),
    verification: /verified/i.test(String(statusMap[email] ?? "")) ? "provider_valid" as const : "unverified" as const,
    confidence: null, sources: [source],
  }));
  for (const raw of contactoutStrings(p.phone)) {
    const phone = normalizePhone(raw);
    if (phone) findings.push({ kind: "phone", value: phone, ...common, verification: "unverified", confidence: null, sources: [source] });
  }
  return findings;
}

export function contactoutErrorMessage(status: number): string {
  if (status === 401 || status === 403) return "Clé API ContactOut refusée (invalide, expirée ou offre API inactive).";
  if (status === 429) return "Limite de requêtes ou de crédits ContactOut atteinte.";
  return `ContactOut a répondu avec une erreur (code ${status}).`;
}

// ---------------------------------------------------------------- Recherche web (Brave Search API)
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const stripTags = (v: string) => v.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

/**
 * Résultats web → profils LinkedIn publics + adresses visibles dans l'extrait de la page.
 * `onlyDomain` : ne garder que les adresses de ce domaine (recherche par entreprise).
 */
export function parseBrave(body: unknown, opts: { onlyDomain?: string | null; companyName?: string | null } = {}): Finding[] {
  const results = arr(obj(obj(body).web).results);
  const findings: Finding[] = [];
  for (const raw of results) {
    const r = obj(raw);
    const url = s(r.url);
    if (!url) continue;
    const title = stripTags(s(r.title) ?? "");
    const description = stripTags(s(r.description) ?? "");
    const source = { provider: "brave" as const, label: "Recherche web", url };

    const linkedin = /linkedin\.com\/in\//i.test(url) ? normalizeLinkedin(url) : null;
    if (linkedin) {
      // « Prénom Nom – Poste – Entreprise | LinkedIn »
      const parts = title.replace(/\s*[|·]\s*LinkedIn.*$/i, "").split(/\s+[-–—]\s+/);
      const [first, ...rest] = (parts[0] ?? "").trim().split(/\s+/);
      if (first && rest.length) {
        findings.push({
          kind: "profile", value: linkedin, linkedinUrl: linkedin,
          firstName: first, lastName: rest.join(" "),
          position: parts[1]?.trim() || null,
          companyName: parts[2]?.trim() || opts.companyName || null,
          verification: "unverified", confidence: null, sources: [source],
        });
      }
    }
    for (const match of `${title} ${description}`.match(EMAIL_RE) ?? []) {
      const email = normalizeEmail(match.replace(/\.$/, ""));
      if (!email) continue;
      const domain = extractDomain(email);
      if (opts.onlyDomain && domain !== opts.onlyDomain) continue;
      findings.push({ kind: "email", value: email, domain, companyName: opts.companyName ?? null, verification: "unverified", confidence: null, sources: [source] });
    }
  }
  return findings;
}

export function braveErrorMessage(status: number): string {
  if (status === 401 || status === 403) return "Clé Brave Search API refusée (invalide ou abonnement inactif).";
  if (status === 429) return "Limite de requêtes Brave Search API atteinte.";
  return `Brave Search API a répondu avec une erreur (code ${status}).`;
}
