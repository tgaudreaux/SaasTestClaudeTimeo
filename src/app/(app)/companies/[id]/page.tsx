import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarPlus, ExternalLink, Globe, MapPin, Phone, Plus, Search, UserRound } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getMemberOptions } from "@/lib/crm/members";
import { formatPhone } from "@/lib/crm/normalize";
import type { NoteKind, ProspectStatus } from "@/lib/crm/constants";
import { deleteCompany } from "@/app/(app)/crm-actions";
import { CompanyForm } from "@/components/crm/company-form";
import { StatusBadge } from "@/components/crm/badges";
import { Timeline, type TimelineItem } from "@/components/crm/timeline";
import { NoteForm } from "@/components/crm/note-form";
import { DeleteButton } from "@/components/crm/delete-button";
import { RunButton } from "@/components/search/run-button";
import { searchCompanyContacts } from "@/app/(app)/search-actions";
import { getIntegrationStatuses } from "@/lib/integrations/store";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Entreprise" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;
// Les recherches auprès des fournisseurs peuvent prendre plusieurs secondes.
export const maxDuration = 60;

const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function CompanyPage({ params, searchParams }: PageProps<"/companies/[id]">) {
  const ctx = await requireContext();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("*").eq("id", id).eq("org_id", ctx.org.id).maybeSingle();
  if (!company) notFound();
  const integrations = await getIntegrationStatuses(ctx.org.id);
  const canSearch = integrations.hunter.configured || integrations.brave.configured;

  const [{ data: contacts }, members] = await Promise.all([
    supabase
      .from("contacts")
      .select("id, first_name, last_name, job_title, status, contact_emails(email, is_primary)")
      .eq("company_id", id)
      .order("last_name"),
    getMemberOptions(ctx.org.id),
  ]);
  const contactIds = (contacts ?? []).map((c) => c.id);
  const notesFilter = contactIds.length ? `company_id.eq.${id},contact_id.in.(${contactIds.join(",")})` : `company_id.eq.${id}`;
  const { data: notes } = await supabase
    .from("notes")
    .select("id, kind, body, occurred_at, contact_id, profiles(full_name, email), contacts(first_name, last_name)")
    .or(notesFilter)
    .order("occurred_at", { ascending: false })
    .limit(100);

  const timeline: TimelineItem[] = (notes ?? []).map((n) => {
    const author = n.profiles as unknown as { full_name: string; email: string } | null;
    const contact = n.contacts as unknown as { first_name: string; last_name: string } | null;
    return {
      id: n.id,
      kind: n.kind as NoteKind,
      body: n.body,
      occurredAt: n.occurred_at,
      author: author ? author.full_name || author.email : null,
      contact: contact && n.contact_id ? { id: n.contact_id, name: `${contact.first_name} ${contact.last_name}`.trim() } : null,
    };
  });
  const ownerName = members.find((m) => m.id === company.owner_id)?.name;
  const canDelete = ctx.role !== "sales";

  return (
    <div className="space-y-6">
      <Link href="/companies" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Entreprises</Link>
      {sp.created && <Alert tone="success">Entreprise créée. Ajoutez maintenant ses contacts.</Alert>}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-lg font-semibold text-primary">
            {company.name[0]?.toUpperCase()}
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{company.name}</h1>
            <p className="text-sm text-muted">{[company.industry, company.city].filter(Boolean).join(" · ") || "Secteur et ville non renseignés"}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSearch ? (
            <RunButton action={searchCompanyContacts.bind(null, company.id)} pendingLabel="Recherche auprès des fournisseurs…" className="pf-btn-primary py-2">
              <Search size={15} /> Rechercher des contacts
            </RunButton>
          ) : (
            <Link href="/settings/integrations" className="pf-btn-secondary py-2" title="Aucun fournisseur de données n'est connecté">
              <Search size={15} /> Connecter un fournisseur de recherche
            </Link>
          )}
          <Link href={`/agenda?company=${company.id}`} className="pf-btn-secondary py-2"><CalendarPlus size={15} /> Planifier une tâche</Link>
        {canDelete && (
          <DeleteButton
            label="Supprimer"
            confirmText={`Supprimer définitivement ${company.name} ? Ses contacts seront conservés, sans entreprise associée.`}
            onDelete={deleteCompany.bind(null, company.id)}
          />
        )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="pf-card">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-sm font-semibold">Contacts ({contacts?.length ?? 0})</h2>
              <Link href={`/contacts/new?company=${company.id}`} className="pf-btn-secondary px-3 py-1.5 text-xs"><Plus size={14} /> Ajouter un contact</Link>
            </div>
            {contacts?.length ? (
              <ul className="divide-y divide-line">
                {contacts.map((c) => {
                  const primary = (c.contact_emails as { email: string; is_primary: boolean }[]).find((e) => e.is_primary);
                  return (
                    <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-muted"><UserRound size={15} /></span>
                      <div className="min-w-0 flex-1">
                        <Link href={`/contacts/${c.id}`} className="text-sm font-medium hover:text-primary">{c.first_name} {c.last_name}</Link>
                        <p className="truncate text-xs text-muted">{[c.job_title, primary?.email].filter(Boolean).join(" · ") || "—"}</p>
                      </div>
                      <StatusBadge status={c.status as ProspectStatus} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-muted">Aucun contact enregistré pour cette entreprise.</p>
            )}
          </section>

          <section className="pf-card p-5">
            <h2 className="mb-4 text-sm font-semibold">Historique des échanges</h2>
            <NoteForm companyId={company.id} />
            <div className="mt-6"><Timeline items={timeline} /></div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="pf-card space-y-3 p-5 text-sm">
            <h2 className="font-semibold">Informations</h2>
            {company.website && (
              <a href={company.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-primary hover:underline">
                <Globe size={15} /> {company.domain ?? company.website} <ExternalLink size={12} />
              </a>
            )}
            {company.phone && <p className="flex items-center gap-2"><Phone size={15} className="text-muted" /> {formatPhone(company.phone)}</p>}
            {(company.address || company.city) && (
              <p className="flex items-start gap-2"><MapPin size={15} className="mt-0.5 text-muted" /> {[company.address, [company.postal_code, company.city].filter(Boolean).join(" "), company.country].filter(Boolean).join(", ")}</p>
            )}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3 text-xs">
              <dt className="text-muted">Responsable</dt><dd>{ownerName ?? "Non attribué"}</dd>
              <dt className="text-muted">Effectif</dt><dd>{company.employee_count ?? "—"}</dd>
              <dt className="text-muted">Premier contact</dt><dd>{company.first_contact_at ? dateFmt.format(new Date(company.first_contact_at)) : "—"}</dd>
              <dt className="text-muted">Dernière interaction</dt><dd>{company.last_interaction_at ? dateFmt.format(new Date(company.last_interaction_at)) : "—"}</dd>
            </dl>
            {company.description && <p className="border-t border-line pt-3 text-muted">{company.description}</p>}
            {company.internal_notes && (
              <div className="rounded-lg bg-warning-soft p-3 text-xs text-ink"><span className="font-medium">Commentaires internes : </span>{company.internal_notes}</div>
            )}
          </section>

          <details className="pf-card group p-5">
            <summary className="cursor-pointer text-sm font-semibold">Modifier la fiche</summary>
            <div className="mt-4">
              <CompanyForm members={members} initial={company} />
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}
