import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getProviderKeys } from "@/lib/integrations/store";
import type { ProviderId } from "@/lib/integrations/providers";
import { mergeFindings } from "./merge";
import {
  braveSearch, contactoutByLinkedin, contactoutEnrich, hunterDomainSearch, hunterEmailFinder,
  type ProviderCall,
} from "./providers";
import type { Finding } from "./types";

export type CompanyQuery = { domain: string | null; company: string | null; limit: number; companyId?: string | null };
export type PersonQuery = {
  firstName: string; lastName: string; domain: string | null; company: string | null;
  linkedinUrl: string | null; contactId?: string | null;
};

const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Appels à lancer pour une recherche par entreprise, selon les fournisseurs configurés. */
export function companyCalls(keys: Partial<Record<ProviderId, string>>, q: CompanyQuery): ProviderCall[] {
  const calls: ProviderCall[] = [];
  const name = q.company ?? q.domain ?? "";
  if (keys.hunter && (q.domain || q.company)) {
    const key = keys.hunter;
    calls.push({ provider: "hunter", run: async () => (await hunterDomainSearch(key, q)).findings });
  }
  if (keys.brave && name) {
    const key = keys.brave;
    calls.push({
      provider: "brave",
      run: async () => {
        const [profiles, published] = await Promise.all([
          braveSearch(key, `site:linkedin.com/in "${name}"`, { companyName: q.company }),
          q.domain ? braveSearch(key, `"@${q.domain}"`, { onlyDomain: q.domain, companyName: q.company }) : Promise.resolve([]),
        ]);
        return [...profiles.filter((f) => f.kind === "profile"), ...published.filter((f) => f.kind === "email")];
      },
    });
  }
  return calls;
}

/** Appels à lancer pour une recherche de personne. */
export function personCalls(keys: Partial<Record<ProviderId, string>>, q: PersonQuery): ProviderCall[] {
  const calls: ProviderCall[] = [];
  if (keys.hunter && (q.domain || q.company)) {
    const key = keys.hunter;
    calls.push({ provider: "hunter", run: () => hunterEmailFinder(key, q) });
  }
  if (keys.contactout) {
    const key = keys.contactout;
    if (q.linkedinUrl) calls.push({ provider: "contactout", run: () => contactoutByLinkedin(key, q.linkedinUrl!) });
    else if (q.domain || q.company) calls.push({ provider: "contactout", run: () => contactoutEnrich(key, q) });
  }
  if (keys.brave) {
    const key = keys.brave;
    const who = `"${[q.firstName, q.lastName].filter(Boolean).join(" ")}"`;
    calls.push({
      provider: "brave",
      run: async () => {
        const [profiles, published] = await Promise.all([
          braveSearch(key, `site:linkedin.com/in ${who}${q.company ? ` "${q.company}"` : ""}`, { companyName: q.company }),
          q.domain ? braveSearch(key, `${who} "@${q.domain}"`, { onlyDomain: q.domain, companyName: q.company }) : Promise.resolve([]),
        ]);
        // On ne garde que les profils dont le nom correspond à la personne recherchée.
        const last = fold(q.lastName);
        return [
          ...profiles.filter((f) => f.kind === "profile" && fold(f.lastName ?? "").includes(last)),
          ...published.filter((f) => f.kind === "email"),
        ];
      },
    });
  }
  return calls;
}

/** Lance les appels en parallèle ; une panne d'un fournisseur n'empêche pas les autres. */
export async function runCalls(calls: ProviderCall[]) {
  const settled = await Promise.allSettled(calls.map((c) => c.run()));
  const errors: Record<string, string> = {};
  const findings: Finding[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") findings.push(...r.value);
    else errors[calls[i].provider] = (r.reason as Error)?.message ?? "Erreur inconnue";
  });
  return { findings: mergeFindings(findings), errors, providers: [...new Set(calls.map((c) => c.provider))] };
}

/** Enregistre une recherche et ses résultats (client utilisateur : RLS appliquée). */
export async function saveRun(orgId: string, run: {
  mode: "company" | "person" | "verify" | "enrich_contact";
  label: string;
  params: Record<string, unknown>;
  providers: string[];
  errors: Record<string, string>;
  findings: Finding[];
  companyId?: string | null;
  contactId?: string | null;
}): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("search_runs")
    .insert({
      org_id: orgId, mode: run.mode, label: run.label.slice(0, 300), params: run.params,
      providers: run.providers, errors: run.errors, result_count: run.findings.length,
      company_id: run.companyId ?? null, contact_id: run.contactId ?? null,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[search] enregistrement impossible", error?.message);
    return null;
  }
  if (run.findings.length) {
    const { error: rErr } = await supabase.from("search_results").insert(
      run.findings.map((f) => ({
        org_id: orgId, run_id: data.id, kind: f.kind, value: f.value,
        first_name: f.firstName ?? null, last_name: f.lastName ?? null, position: f.position?.slice(0, 200) ?? null,
        company_name: f.companyName?.slice(0, 200) ?? null, domain: f.domain ?? null, linkedin_url: f.linkedinUrl ?? null,
        sources: f.sources, verification_status: f.verification, confidence: f.confidence ?? null,
      })),
    );
    if (rErr) console.error("[search] résultats non enregistrés", rErr.message);
  }
  return data.id;
}

export async function configuredKeys(orgId: string) {
  return getProviderKeys(orgId);
}

/** Libellé de source enregistré sur la coordonnée importée (ex. « Hunter.io + Recherche web »). */
export function sourceLabel(sources: { label: string }[]): string {
  return [...new Set(sources.map((s) => s.label))].join(" + ").slice(0, 120) || "Recherche";
}
