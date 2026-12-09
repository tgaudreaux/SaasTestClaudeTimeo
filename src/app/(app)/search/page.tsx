import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Building2, History, MailCheck, Settings, User } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getIntegrationStatuses } from "@/lib/integrations/store";
import { PROVIDER_IDS, PROVIDERS } from "@/lib/integrations/providers";
import { CompanySearchForm, PersonSearchForm, VerifyForm } from "@/components/search/search-forms";

export const metadata: Metadata = { title: "Recherche de contacts" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;
// Les recherches auprès des fournisseurs peuvent prendre plusieurs secondes.
export const maxDuration = 60;

const MODES = [
  { id: "company", label: "Par entreprise", icon: Building2, help: "Trouve les adresses professionnelles publiées pour un domaine (Hunter.io) et les profils publics de ses collaborateurs (recherche web)." },
  { id: "person", label: "Une personne", icon: User, help: "Cherche l'adresse d'une personne précise auprès de Hunter.io et ContactOut, et son profil public via la recherche web." },
  { id: "verify", label: "Vérifier une adresse", icon: MailCheck, help: "Contrôle la délivrabilité d'une adresse avec Hunter.io." },
] as const;
const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const mode = MODES.find((m) => m.id === sp.mode) ?? MODES[0];
  const supabase = await createClient();
  const [statuses, { data: runs }] = await Promise.all([
    getIntegrationStatuses(ctx.org.id),
    supabase
      .from("search_runs")
      .select("id, label, mode, result_count, errors, created_at, profiles(full_name, email)")
      .eq("org_id", ctx.org.id)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);
  const configured = PROVIDER_IDS.filter((p) => statuses[p].configured);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Recherche de contacts</h1>
        <p className="mt-1 text-sm text-muted">
          Tous les fournisseurs connectés sont interrogés en même temps ; chaque résultat garde sa source et son statut de vérification.
          Aucune adresse n&apos;est inventée ni déduite d&apos;un modèle.
        </p>
      </div>

      <div className="pf-card flex flex-wrap items-center gap-2 p-3 text-sm">
        <span className="text-muted">Fournisseurs :</span>
        {PROVIDER_IDS.map((p) => (
          <span key={p} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${statuses[p].configured && statuses[p].status === "ok" ? "bg-success-soft text-success ring-success/20" : statuses[p].configured ? "bg-danger-soft text-danger ring-danger/20" : "bg-surface-2 text-muted ring-line"}`}>
            {PROVIDERS[p].name} · {statuses[p].configured ? (statuses[p].status === "ok" ? "connecté" : "erreur") : "non configuré"}
          </span>
        ))}
        <Link href="/settings/integrations" className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><Settings size={13} /> Gérer</Link>
      </div>

      {configured.length === 0 && (
        <div className="flex gap-3 rounded-xl border border-warning/20 bg-warning-soft p-4 text-sm text-warning">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>
            Aucun fournisseur n&apos;est encore connecté : les recherches ne peuvent pas être lancées.{" "}
            {ctx.role === "admin"
              ? <Link href="/settings/integrations" className="font-medium underline">Ajouter une clé API</Link>
              : "Demandez à un administrateur d'ajouter une clé API dans Paramètres → Intégrations."}
          </p>
        </div>
      )}

      <section className="pf-card">
        <nav className="flex gap-1 border-b border-line px-3 pt-3" aria-label="Type de recherche">
          {MODES.map((m) => (
            <Link
              key={m.id}
              href={`/search?mode=${m.id}`}
              aria-current={m.id === mode.id ? "page" : undefined}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 pb-2.5 text-sm ${m.id === mode.id ? "border-primary font-medium text-primary" : "border-transparent text-muted hover:text-ink"}`}
            >
              <m.icon size={15} /> {m.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-4 p-5">
          <p className="text-sm text-muted">{mode.help}</p>
          {mode.id === "company" && <CompanySearchForm defaults={{ domain: typeof sp.domain === "string" ? sp.domain : undefined }} />}
          {mode.id === "person" && <PersonSearchForm />}
          {mode.id === "verify" && <VerifyForm />}
        </div>
      </section>

      <section className="pf-card p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><History size={16} /> Recherches récentes</h2>
        {runs?.length ? (
          <ul className="mt-3 divide-y divide-line">
            {runs.map((r) => {
              const author = r.profiles as unknown as { full_name: string; email: string } | null;
              const failed = Object.keys((r.errors as Record<string, string>) ?? {}).length;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <Link href={`/search/${r.id}`} className="min-w-0 flex-1 truncate font-medium hover:text-primary">{r.label}</Link>
                  {failed > 0 && <span className="text-xs text-danger">{failed} fournisseur{failed > 1 ? "s" : ""} en erreur</span>}
                  <span className="text-xs text-muted">{r.result_count} résultat{r.result_count > 1 ? "s" : ""}</span>
                  <span className="text-xs text-muted">{author?.full_name || author?.email} · {fmt.format(new Date(r.created_at))}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Aucune recherche pour le moment.</p>
        )}
      </section>
    </div>
  );
}
