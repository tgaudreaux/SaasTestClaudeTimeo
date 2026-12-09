import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, CalendarClock, CalendarPlus, ExternalLink, Mail, Search } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getMemberOptions } from "@/lib/crm/members";
import type { NoteKind, PhoneKind, ProspectStatus, VerificationStatus } from "@/lib/crm/constants";
import { deleteContact } from "@/app/(app)/crm-actions";
import { ContactForm } from "@/components/crm/contact-form";
import { ChannelList, type Channel } from "@/components/crm/channels";
import { StatusSelect } from "@/components/crm/status-select";
import { Timeline, type TimelineItem } from "@/components/crm/timeline";
import { NoteForm } from "@/components/crm/note-form";
import { DeleteButton } from "@/components/crm/delete-button";
import { Alert } from "@/components/ui/alert";
import { RunButton } from "@/components/search/run-button";
import { searchContact } from "@/app/(app)/search-actions";
import { getIntegrationStatuses } from "@/lib/integrations/store";
import { TaskList, type TaskView } from "@/components/agenda/task-list";

export const metadata: Metadata = { title: "Contact" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;
// Les recherches auprès des fournisseurs peuvent prendre plusieurs secondes.
export const maxDuration = 60;

const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

type ChannelRow = {
  id: string; is_primary: boolean; verification_status: VerificationStatus; source: string;
  source_url?: string | null; collected_at: string; email?: string; phone?: string; kind?: PhoneKind;
};

export default async function ContactPage({ params, searchParams }: PageProps<"/contacts/[id]">) {
  const ctx = await requireContext();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const { data: contact } = await supabase
    .from("contacts")
    .select("*, companies(id, name, city), contact_emails(*), contact_phones(*)")
    .eq("id", id)
    .eq("org_id", ctx.org.id)
    .maybeSingle();
  if (!contact) notFound();

  const [{ data: notes }, { data: companies }, members, integrations, { data: tasks }] = await Promise.all([
    supabase.from("notes").select("id, kind, body, occurred_at, profiles(full_name, email)").eq("contact_id", id).order("occurred_at", { ascending: false }).limit(100),
    supabase.from("companies").select("id, name").eq("org_id", ctx.org.id).order("name").limit(1000),
    getMemberOptions(ctx.org.id),
    getIntegrationStatuses(ctx.org.id),
    supabase.from("tasks").select("id, title, kind, due_at, done_at, assignee_id").eq("contact_id", id).is("done_at", null).order("due_at", { nullsFirst: false }).limit(20),
  ]);
  const canSearch = integrations.hunter.configured || integrations.contactout.configured || integrations.brave.configured;

  const toChannel = (r: ChannelRow): Channel => ({
    id: r.id,
    value: (r.email ?? r.phone)!,
    isPrimary: r.is_primary,
    status: r.verification_status,
    source: r.source,
    sourceUrl: r.source_url ?? null,
    collectedAt: r.collected_at,
    kind: r.kind,
  });
  const byPrimary = (a: ChannelRow, b: ChannelRow) => Number(b.is_primary) - Number(a.is_primary) || a.collected_at.localeCompare(b.collected_at);
  const emails = (contact.contact_emails as ChannelRow[]).sort(byPrimary).map(toChannel);
  const phones = (contact.contact_phones as ChannelRow[]).sort(byPrimary).map(toChannel);
  const company = contact.companies as { id: string; name: string; city: string | null } | null;
  const ownerName = members.find((m) => m.id === contact.owner_id)?.name;
  const fullName = `${contact.first_name} ${contact.last_name}`.trim();

  const timeline: TimelineItem[] = (notes ?? []).map((n) => {
    const author = n.profiles as unknown as { full_name: string; email: string } | null;
    return { id: n.id, kind: n.kind as NoteKind, body: n.body, occurredAt: n.occurred_at, author: author ? author.full_name || author.email : null };
  });
  const overdue = contact.next_action_at && contact.next_action_at < new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <Link href="/contacts" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Contacts</Link>
      {sp.created && <Alert tone="success">Contact créé.</Alert>}
      {contact.status === "do_not_contact" && (
        <Alert tone="error">Ce contact ne souhaite plus être contacté. Aucun envoi ne doit lui être adressé.</Alert>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-lg font-semibold text-primary">
            {(contact.first_name[0] ?? contact.last_name[0] ?? "?").toUpperCase()}
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{fullName}</h1>
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
              {contact.job_title ?? "Fonction non renseignée"}
              {company && (
                <Link href={`/companies/${company.id}`} className="inline-flex items-center gap-1 hover:text-primary">
                  · <Building2 size={14} /> {company.name}
                </Link>
              )}
              {contact.linkedin_url && (
                <a href={contact.linkedin_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  · LinkedIn <ExternalLink size={12} />
                </a>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSearch && (
            <RunButton action={searchContact.bind(null, contact.id)} pendingLabel="Recherche…" className="pf-btn-secondary py-2">
              <Search size={15} /> Rechercher ses coordonnées
            </RunButton>
          )}
          {contact.status !== "do_not_contact" && emails.length > 0 && (
            <Link href={`/emails/new?contact=${contact.id}`} className="pf-btn-secondary py-2"><Mail size={15} /> Préparer un e-mail</Link>
          )}
          <Link href={`/agenda?contact=${contact.id}`} className="pf-btn-secondary py-2"><CalendarPlus size={15} /> Planifier une tâche</Link>
          <StatusSelect contactId={contact.id} status={contact.status as ProspectStatus} />
          {ctx.role !== "sales" && (
            <DeleteButton label="Supprimer" confirmText={`Supprimer définitivement ${fullName} et tout son historique ?`} onDelete={deleteContact.bind(null, contact.id)} />
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="pf-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Adresses e-mail</h2>
            <ChannelList type="email" contactId={contact.id} items={emails} canVerify={integrations.hunter.configured} />
          </section>
          <section className="pf-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Téléphones professionnels</h2>
            <ChannelList type="phone" contactId={contact.id} items={phones} />
          </section>
          <section className="pf-card p-5">
            <h2 className="mb-4 text-sm font-semibold">Historique des échanges</h2>
            <NoteForm contactId={contact.id} />
            <div className="mt-6"><Timeline items={timeline} /></div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="pf-card space-y-3 p-5 text-sm">
            <h2 className="font-semibold">Suivi</h2>
            <div className={`rounded-lg p-3 ${overdue ? "bg-danger-soft" : "bg-surface-2"}`}>
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted"><CalendarClock size={14} /> Prochaine action</p>
              <p className="mt-1">{contact.next_action ?? "Aucune action prévue"}</p>
              {contact.next_action_at && (
                <p className={`text-xs ${overdue ? "font-medium text-danger" : "text-muted"}`}>
                  {overdue ? "En retard — prévue le " : "Prévue le "}{dateFmt.format(new Date(contact.next_action_at))}
                </p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <dt className="text-muted">Responsable</dt><dd>{ownerName ?? "Non attribué"}</dd>
              <dt className="text-muted">Service</dt><dd>{contact.department ?? "—"}</dd>
              <dt className="text-muted">Créé le</dt><dd>{dateFmt.format(new Date(contact.created_at))}</dd>
              <dt className="text-muted">Modifié le</dt><dd>{dateFmt.format(new Date(contact.updated_at))}</dd>
            </dl>
          </section>
          <section className="pf-card p-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Tâches à faire</h2>
              <Link href={`/agenda?contact=${contact.id}`} className="text-xs font-medium text-primary hover:underline">Ajouter</Link>
            </div>
            <TaskList compact tasks={(tasks ?? []).map<TaskView>((t) => ({ id: t.id, title: t.title, kind: t.kind, dueAt: t.due_at, done: Boolean(t.done_at), assignee: members.find((m) => m.id === t.assignee_id)?.name ?? null, contact: null }))} empty="Aucune tâche en cours." />
          </section>
          <details className="pf-card p-5">
            <summary className="cursor-pointer text-sm font-semibold">Modifier la fiche</summary>
            <div className="mt-4">
              <ContactForm members={members} companies={companies ?? []} initial={contact} />
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}
