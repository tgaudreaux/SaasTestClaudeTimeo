import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Plus, Search } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getMemberOptions } from "@/lib/crm/members";
import { searchTerm } from "@/lib/crm/normalize";
import { Alert } from "@/components/ui/alert";
import { BatchForm } from "@/components/search/batch-form";
import { batchCompanySearch } from "@/app/(app)/search-actions";
import { getIntegrationStatuses } from "@/lib/integrations/store";
import { MAX_BATCH_COMPANIES } from "@/lib/search/limits";

export const metadata: Metadata = { title: "Entreprises" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;
// Les recherches auprès des fournisseurs peuvent prendre plusieurs secondes.
export const maxDuration = 60;

const PAGE_SIZE = 50;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const q = searchTerm(sp.q);
  const owner = typeof sp.owner === "string" ? sp.owner : "";
  const industry = searchTerm(sp.industry);
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("companies")
    .select("id, name, domain, industry, city, owner_id, last_interaction_at, contacts(count)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`name.ilike.%${q}%,domain.ilike.%${q}%,city.ilike.%${q}%`);
  if (owner === "me") query = query.eq("owner_id", ctx.user.id);
  else if (owner === "none") query = query.is("owner_id", null);
  else if (/^[0-9a-f-]{36}$/.test(owner)) query = query.eq("owner_id", owner);
  if (industry) query = query.ilike("industry", `%${industry}%`);

  const [{ data, count }, members, integrations] = await Promise.all([query, getMemberOptions(ctx.org.id), getIntegrationStatuses(ctx.org.id)]);
  const canSearch = integrations.hunter.configured || integrations.brave.configured;
  const names = new Map(members.map((m) => [m.id, m.name]));
  const rows = data ?? [];
  const total = count ?? 0;
  const filtered = Boolean(q || owner || industry);
  const pageLink = (p: number) => `/companies?${new URLSearchParams({ ...(q && { q }), ...(owner && { owner }), ...(industry && { industry }), page: String(p) })}`;

  return (
    <div className="space-y-6">
      {sp.deleted && <Alert tone="success">L&apos;entreprise a été supprimée.</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Entreprises</h1>
          <p className="mt-1 text-sm text-muted">{total} entreprise{total > 1 ? "s" : ""}{filtered ? " correspondant aux filtres" : ""}</p>
        </div>
        <Link href="/companies/new" className="pf-btn-primary"><Plus size={16} /> Nouvelle entreprise</Link>
      </div>

      <form className="pf-card flex flex-wrap items-center gap-3 p-3" role="search">
        <div className="relative min-w-60 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder="Nom, domaine ou ville…" className="pf-input pl-9" aria-label="Rechercher" />
        </div>
        <input name="industry" defaultValue={industry} placeholder="Secteur" className="pf-input w-44" aria-label="Secteur" />
        <select name="owner" defaultValue={owner} className="pf-input w-52" aria-label="Responsable">
          <option value="">Tous les responsables</option>
          <option value="me">Mes entreprises</option>
          <option value="none">Non attribuées</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className="pf-btn-secondary">Filtrer</button>
        {filtered && <Link href="/companies" className="text-sm text-muted hover:text-ink">Réinitialiser</Link>}
      </form>

      {rows.length === 0 ? (
        <div className="pf-card flex flex-col items-center px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary"><Building2 size={22} /></span>
          <h2 className="mt-4 font-semibold">{filtered ? "Aucun résultat" : "Aucune entreprise pour le moment"}</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            {filtered ? "Modifiez ou réinitialisez les filtres." : "Ajoutez votre première entreprise cible pour commencer à organiser votre prospection."}
          </p>
          {!filtered && <Link href="/companies/new" className="pf-btn-primary mt-5"><Plus size={16} /> Ajouter une entreprise</Link>}
        </div>
      ) : (
        <BatchForm
          action={batchCompanySearch}
          field="company_ids"
          max={MAX_BATCH_COMPANIES}
          label="Rechercher les contacts"
          help="Cochez des entreprises pour rechercher automatiquement leurs contacts auprès de tous les fournisseurs connectés."
          disabledReason={canSearch ? null : "Recherche automatique : connectez Hunter.io ou la recherche web dans Paramètres → Intégrations."}
        >
        <div className="pf-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                {canSearch && <th className="w-10 px-4 py-3"><span className="sr-only">Sélection</span></th>}
                <th className="px-5 py-3 font-medium">Entreprise</th>
                <th className="px-5 py-3 font-medium">Secteur</th>
                <th className="px-5 py-3 font-medium">Ville</th>
                <th className="px-5 py-3 font-medium">Contacts</th>
                <th className="px-5 py-3 font-medium">Responsable</th>
                <th className="px-5 py-3 font-medium">Dernière interaction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-surface-2/60">
                  {canSearch && <td className="px-4 py-3"><input type="checkbox" name="company_ids" value={c.id} aria-label={`Sélectionner ${c.name}`} /></td>}
                  <td className="px-5 py-3">
                    <Link href={`/companies/${c.id}`} className="font-medium hover:text-primary">{c.name}</Link>
                    {c.domain && <p className="text-xs text-muted">{c.domain}</p>}
                  </td>
                  <td className="px-5 py-3 text-muted">{c.industry ?? "—"}</td>
                  <td className="px-5 py-3 text-muted">{c.city ?? "—"}</td>
                  <td className="px-5 py-3">{(c.contacts as unknown as { count: number }[])[0]?.count ?? 0}</td>
                  <td className="px-5 py-3 text-muted">{c.owner_id ? names.get(c.owner_id) ?? "—" : "—"}</td>
                  <td className="px-5 py-3 text-muted">{c.last_interaction_at ? dateFmt.format(new Date(c.last_interaction_at)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </BatchForm>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted">
          <span>Page {page} sur {Math.ceil(total / PAGE_SIZE)}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={pageLink(page - 1)} className="pf-btn-secondary py-1.5">Précédente</Link>}
            {page * PAGE_SIZE < total && <Link href={pageLink(page + 1)} className="pf-btn-secondary py-1.5">Suivante</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
