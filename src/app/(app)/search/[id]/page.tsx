import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, SearchX } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { PROVIDERS, type ProviderId } from "@/lib/integrations/providers";
import type { VerificationStatus } from "@/lib/crm/constants";
import { ResultsTable, type ResultView } from "@/components/search/results-table";

export const metadata: Metadata = { title: "Résultats de recherche" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;
// Les recherches auprès des fournisseurs peuvent prendre plusieurs secondes.
export const maxDuration = 60;

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

export default async function SearchRunPage({ params }: PageProps<"/search/[id]">) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: run } = await supabase
    .from("search_runs")
    .select("id, label, mode, providers, errors, created_at, contact_id, company_id, contacts(first_name, last_name), companies(name)")
    .eq("id", id)
    .eq("org_id", ctx.org.id)
    .maybeSingle();
  if (!run) notFound();

  const { data: results } = await supabase.from("search_results").select("*").eq("run_id", id).order("created_at");
  // Coordonnées déjà présentes dans le CRM (même si elles n'ont pas été ajoutées depuis cette recherche).
  const emails = (results ?? []).filter((r) => r.kind === "email" && r.value).map((r) => r.value as string);
  const { data: known } = emails.length
    ? await supabase.from("contact_emails").select("email, contact_id").eq("org_id", ctx.org.id).in("email", emails)
    : { data: [] as { email: string; contact_id: string }[] };
  const knownMap = new Map((known ?? []).map((k) => [String(k.email).toLowerCase(), k.contact_id]));

  const rows: ResultView[] = (results ?? []).map((r) => ({
    id: r.id,
    kind: r.kind,
    value: r.value ?? "",
    name: [r.first_name, r.last_name].filter(Boolean).join(" ") || null,
    position: r.position,
    company: r.company_name,
    linkedinUrl: r.linkedin_url,
    sources: (r.sources as ResultView["sources"]) ?? [],
    verification: r.verification_status as VerificationStatus,
    confidence: r.confidence,
    contactId: r.imported_contact_id ?? (r.kind === "email" ? knownMap.get(String(r.value).toLowerCase()) ?? null : null),
  }));
  const errors = Object.entries((run.errors as Record<string, string>) ?? {});
  const contact = run.contacts as unknown as { first_name: string; last_name: string } | null;
  const company = run.companies as unknown as { name: string } | null;

  return (
    <div className="space-y-6">
      <Link href="/search" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Recherche de contacts</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{run.label}</h1>
        <p className="mt-1 text-sm text-muted">
          {fmt.format(new Date(run.created_at))} · interrogés : {(run.providers as ProviderId[]).map((p) => PROVIDERS[p]?.name ?? p).join(", ") || "—"}
          {contact && <> · pour la fiche <Link href={`/contacts/${run.contact_id}`} className="text-primary hover:underline">{contact.first_name} {contact.last_name}</Link></>}
          {company && <> · entreprise <Link href={`/companies/${run.company_id}`} className="text-primary hover:underline">{company.name}</Link></>}
        </p>
      </div>

      {errors.map(([p, msg]) => (
        <div key={p} className="flex gap-2.5 rounded-lg border border-warning/20 bg-warning-soft px-3.5 py-3 text-sm text-warning">
          <AlertTriangle size={18} className="mt-px shrink-0" />
          <p><strong>{PROVIDERS[p as ProviderId]?.name ?? p}</strong> : {msg}</p>
        </div>
      ))}

      {rows.length === 0 ? (
        <div className="pf-card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-muted"><SearchX size={22} /></span>
          <h2 className="mt-4 font-semibold">Aucun résultat</h2>
          <p className="mt-1 max-w-md text-sm text-muted">Les fournisseurs interrogés n&apos;ont renvoyé aucune coordonnée pour cette recherche. Essayez avec le nom de domaine exact ou un autre fournisseur.</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">
            {rows.length} résultat{rows.length > 1 ? "s" : ""} distinct{rows.length > 1 ? "s" : ""}. Une même coordonnée trouvée par plusieurs sources n&apos;apparaît qu&apos;une fois, avec toutes ses sources.
            « Valide selon le fournisseur » n&apos;est pas une confirmation : seul un échange réel permet de passer une adresse en « Vérifié ».
          </p>
          <ResultsTable runId={run.id} rows={rows} attachTo={run.contact_id} />
        </>
      )}
    </div>
  );
}
