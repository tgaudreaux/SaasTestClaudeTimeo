import type { Metadata } from "next";
import Link from "next/link";
import { Columns3, List, Plus, Search, Users } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getMemberOptions } from "@/lib/crm/members";
import { searchTerm } from "@/lib/crm/normalize";
import { PROSPECT_STATUSES, STATUS_LABELS, type ProspectStatus, type VerificationStatus } from "@/lib/crm/constants";
import { StatusBadge, VerificationBadge } from "@/components/crm/badges";
import { Kanban, type KanbanCard } from "@/components/crm/kanban";
import { Alert } from "@/components/ui/alert";
import { BatchForm } from "@/components/search/batch-form";
import { batchEnrichContacts } from "@/app/(app)/search-actions";
import { getIntegrationStatuses } from "@/lib/integrations/store";
import { MAX_BATCH_CONTACTS } from "@/lib/search/limits";

export const metadata: Metadata = { title: "Contacts" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;
// Les recherches auprès des fournisseurs peuvent prendre plusieurs secondes.
export const maxDuration = 60;

const PAGE_SIZE = 50;
const KANBAN_LIMIT = 500;
const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

type EmailRow = { email: string; is_primary: boolean; verification_status: VerificationStatus };

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const view = sp.view === "kanban" ? "kanban" : "table";
  const q = searchTerm(sp.q);
  const status = PROSPECT_STATUSES.includes(sp.status as ProspectStatus) ? (sp.status as ProspectStatus) : "";
  const owner = typeof sp.owner === "string" ? sp.owner : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();

  // Recherche aussi par adresse e-mail
  let emailMatches: string[] = [];
  if (q) {
    const { data } = await supabase.from("contact_emails").select("contact_id").eq("org_id", ctx.org.id).ilike("email", `%${q}%`).limit(200);
    emailMatches = [...new Set((data ?? []).map((r) => r.contact_id as string))];
  }

  let query = supabase
    .from("contacts")
    .select("id, first_name, last_name, job_title, status, owner_id, next_action, next_action_at, company_id, companies(name), contact_emails(email, is_primary, verification_status)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("updated_at", { ascending: false });
  if (q) {
    const parts = [`first_name.ilike.%${q}%`, `last_name.ilike.%${q}%`, `job_title.ilike.%${q}%`];
    if (emailMatches.length) parts.push(`id.in.(${emailMatches.join(",")})`);
    query = query.or(parts.join(","));
  }
  if (status && view === "table") query = query.eq("status", status);
  if (owner === "me") query = query.eq("owner_id", ctx.user.id);
  else if (owner === "none") query = query.is("owner_id", null);
  else if (/^[0-9a-f-]{36}$/.test(owner)) query = query.eq("owner_id", owner);
  query = view === "kanban" ? query.limit(KANBAN_LIMIT) : query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const [{ data, count }, members, integrations] = await Promise.all([query, getMemberOptions(ctx.org.id), getIntegrationStatuses(ctx.org.id)]);
  const canEnrich = integrations.hunter.configured || integrations.contactout.configured;
  const names = new Map(members.map((m) => [m.id, m.name]));
  const rows = data ?? [];
  const total = count ?? 0;
  const filtered = Boolean(q || status || owner);
  const params = (extra: Record<string, string>) =>
    `/contacts?${new URLSearchParams({ ...(q && { q }), ...(status && { status }), ...(owner && { owner }), view, ...extra })}`;

  return (
    <div className="space-y-6">
      {sp.deleted && <Alert tone="success">Le contact a été supprimé.</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Contacts</h1>
          <p className="mt-1 text-sm text-muted">{total} contact{total > 1 ? "s" : ""}{filtered ? " correspondant aux filtres" : ""}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Affichage">
            <Link href={params({ view: "table" })} aria-current={view === "table" ? "page" : undefined} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${view === "table" ? "bg-primary-soft font-medium text-primary" : "text-muted hover:text-ink"}`}><List size={15} /> Tableau</Link>
            <Link href={params({ view: "kanban" })} aria-current={view === "kanban" ? "page" : undefined} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${view === "kanban" ? "bg-primary-soft font-medium text-primary" : "text-muted hover:text-ink"}`}><Columns3 size={15} /> Kanban</Link>
          </div>
          <Link href="/contacts/new" className="pf-btn-primary"><Plus size={16} /> Nouveau contact</Link>
        </div>
      </div>

      <form className="pf-card flex flex-wrap items-center gap-3 p-3" role="search">
        <input type="hidden" name="view" value={view} />
        <div className="relative min-w-60 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder="Nom, fonction ou e-mail…" className="pf-input pl-9" aria-label="Rechercher" />
        </div>
        {view === "table" && (
          <select name="status" defaultValue={status} className="pf-input w-56" aria-label="Statut">
            <option value="">Tous les statuts</option>
            {PROSPECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        )}
        <select name="owner" defaultValue={owner} className="pf-input w-52" aria-label="Responsable">
          <option value="">Tous les responsables</option>
          <option value="me">Mes contacts</option>
          <option value="none">Non attribués</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className="pf-btn-secondary">Filtrer</button>
        {filtered && <Link href={`/contacts?view=${view}`} className="text-sm text-muted hover:text-ink">Réinitialiser</Link>}
      </form>

      {rows.length === 0 && !filtered ? (
        <div className="pf-card flex flex-col items-center px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary"><Users size={22} /></span>
          <h2 className="mt-4 font-semibold">Aucun contact pour le moment</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">Ajoutez vos premiers interlocuteurs : nom, fonction, entreprise et coordonnées professionnelles avec leur source.</p>
          <Link href="/contacts/new" className="pf-btn-primary mt-5"><Plus size={16} /> Ajouter un contact</Link>
        </div>
      ) : view === "kanban" ? (
        <>
          {total > KANBAN_LIMIT && <Alert tone="info">Le Kanban affiche les {KANBAN_LIMIT} contacts modifiés le plus récemment. Utilisez les filtres pour affiner.</Alert>}
          <Kanban
            cards={rows.map<KanbanCard>((c) => ({
              id: c.id,
              name: `${c.first_name} ${c.last_name}`.trim(),
              company: (c.companies as unknown as { name: string } | null)?.name ?? null,
              jobTitle: c.job_title,
              status: c.status as ProspectStatus,
            }))}
          />
        </>
      ) : rows.length === 0 ? (
        <p className="pf-card px-6 py-12 text-center text-sm text-muted">Aucun contact ne correspond aux filtres.</p>
      ) : (
        <BatchForm
          action={batchEnrichContacts}
          field="contact_ids"
          max={MAX_BATCH_CONTACTS}
          label="Compléter automatiquement"
          help="Cochez des contacts : leurs adresses professionnelles sont recherchées (Hunter.io, ContactOut) et ajoutées avec leur source et leur statut."
          disabledReason={canEnrich ? null : "Complétion automatique : connectez Hunter.io ou ContactOut dans Paramètres → Intégrations."}
        >
        <div className="pf-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                {canEnrich && <th className="w-10 px-4 py-3"><span className="sr-only">Sélection</span></th>}
                <th className="px-5 py-3 font-medium">Contact</th>
                <th className="px-5 py-3 font-medium">Entreprise</th>
                <th className="px-5 py-3 font-medium">E-mail principal</th>
                <th className="px-5 py-3 font-medium">Statut</th>
                <th className="px-5 py-3 font-medium">Responsable</th>
                <th className="px-5 py-3 font-medium">Prochaine action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => {
                const emails = c.contact_emails as EmailRow[];
                const primary = emails.find((e) => e.is_primary) ?? emails[0];
                const company = c.companies as unknown as { name: string } | null;
                return (
                  <tr key={c.id} className="hover:bg-surface-2/60">
                    {canEnrich && <td className="px-4 py-3"><input type="checkbox" name="contact_ids" value={c.id} aria-label={`Sélectionner ${c.first_name} ${c.last_name}`} /></td>}
                    <td className="px-5 py-3">
                      <Link href={`/contacts/${c.id}`} className="font-medium hover:text-primary">{c.first_name} {c.last_name}</Link>
                      {c.job_title && <p className="text-xs text-muted">{c.job_title}</p>}
                    </td>
                    <td className="px-5 py-3">
                      {company && c.company_id ? <Link href={`/companies/${c.company_id}`} className="text-muted hover:text-primary">{company.name}</Link> : <span className="text-muted">—</span>}
                    </td>
                    <td className="px-5 py-3">
                      {primary ? (
                        <div className="space-y-1">
                          <p className="text-[13px]">{primary.email}</p>
                          <VerificationBadge status={primary.verification_status} />
                        </div>
                      ) : <span className="text-muted">—</span>}
                    </td>
                    <td className="px-5 py-3"><StatusBadge status={c.status as ProspectStatus} /></td>
                    <td className="px-5 py-3 text-muted">{c.owner_id ? names.get(c.owner_id) ?? "—" : "—"}</td>
                    <td className="px-5 py-3 text-muted">
                      {c.next_action ? <>{c.next_action}{c.next_action_at && <span className="block text-xs">{dateFmt.format(new Date(c.next_action_at))}</span>}</> : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </BatchForm>
      )}

      {view === "table" && total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted">
          <span>Page {page} sur {Math.ceil(total / PAGE_SIZE)}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={params({ page: String(page - 1) })} className="pf-btn-secondary py-1.5">Précédente</Link>}
            {page * PAGE_SIZE < total && <Link href={params({ page: String(page + 1) })} className="pf-btn-secondary py-1.5">Suivante</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
