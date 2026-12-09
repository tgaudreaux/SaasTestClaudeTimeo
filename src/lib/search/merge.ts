import type { VerificationStatus } from "@/lib/crm/constants";
import type { Finding } from "./types";

const RANK: Record<VerificationStatus, number> = { verified: 5, provider_valid: 4, uncertain: 3, unverified: 2, unavailable: 1, invalid: 0 };

/** Deux sources contradictoires (valide / invalide) → « Incertain » ; sinon le statut le plus informatif. */
export function combineVerification(a: VerificationStatus, b: VerificationStatus): VerificationStatus {
  const valid = (x: VerificationStatus) => x === "verified" || x === "provider_valid";
  if ((a === "invalid" && valid(b)) || (b === "invalid" && valid(a))) return "uncertain";
  if (a === "invalid" || b === "invalid") return "invalid";
  return RANK[a] >= RANK[b] ? a : b;
}

const keyOf = (f: Finding) =>
  f.kind === "profile"
    ? `profile:${(f.linkedinUrl ?? f.value ?? "").toLowerCase().replace(/^https:\/\/[a-z]{2,3}\./, "https://www.")}`
    : `${f.kind}:${(f.value ?? "").toLowerCase()}`;

/**
 * Fusionne les résultats de plusieurs fournisseurs : une même coordonnée trouvée
 * par plusieurs sources n'apparaît qu'une fois, avec TOUTES ses sources.
 * Un profil déjà couvert par un e-mail (même LinkedIn) est retiré.
 */
export function mergeFindings(findings: Finding[]): Finding[] {
  const map = new Map<string, Finding>();
  for (const f of findings) {
    if (!f.value) continue;
    const k = keyOf(f);
    const prev = map.get(k);
    if (!prev) {
      map.set(k, { ...f, sources: [...f.sources] });
      continue;
    }
    for (const src of f.sources) {
      if (!prev.sources.some((p) => p.provider === src.provider && (p.url ?? "") === (src.url ?? ""))) prev.sources.push(src);
    }
    prev.verification = combineVerification(prev.verification, f.verification);
    prev.confidence = Math.max(prev.confidence ?? -1, f.confidence ?? -1) >= 0 ? Math.max(prev.confidence ?? 0, f.confidence ?? 0) : null;
    for (const field of ["firstName", "lastName", "position", "companyName", "domain", "linkedinUrl"] as const) {
      if (!prev[field] && f[field]) prev[field] = f[field];
    }
  }
  const all = [...map.values()];
  const linkedWithEmail = new Set(all.filter((f) => f.kind !== "profile" && f.linkedinUrl).map((f) => f.linkedinUrl!.toLowerCase()));
  return all
    .filter((f) => f.kind !== "profile" || !linkedWithEmail.has((f.linkedinUrl ?? "").toLowerCase()))
    .sort((a, b) =>
      ["email", "phone", "profile"].indexOf(a.kind) - ["email", "phone", "profile"].indexOf(b.kind) ||
      b.sources.length - a.sources.length ||
      RANK[b.verification] - RANK[a.verification] ||
      (b.confidence ?? -1) - (a.confidence ?? -1),
    );
}
