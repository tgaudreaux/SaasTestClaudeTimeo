import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { composerData } from "@/lib/modules/composer-data";
import { deleteEmail } from "@/app/(app)/module-actions";
import { EmailComposer } from "@/components/modules/email-composer";
import { EmailActions } from "@/components/modules/email-actions";
import { DeleteButton } from "@/components/crm/delete-button";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "E-mail" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" });

export default async function EmailPage({ params, searchParams }: PageProps<"/emails/[id]">) {
  const ctx = await requireContext();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: m } = await supabase
    .from("email_messages")
    .select("id, to_email, subject, body, status, sent_at, contact_id, template_id, campaign_id, contacts(first_name, last_name), campaigns(name)")
    .eq("id", id)
    .eq("org_id", ctx.org.id)
    .maybeSingle();
  if (!m) notFound();
  const contact = m.contacts as unknown as { first_name: string; last_name: string } | null;
  const campaign = m.campaigns as unknown as { name: string } | null;
  const editing = sp.edit === "1" && m.status === "draft";

  return (
    <div className="space-y-6">
      <Link href={`/emails${m.status === "sent" ? "?tab=sent" : ""}`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> E-mails</Link>
      {sp.saved && <Alert tone="success">Brouillon enregistré. Ouvrez-le dans votre messagerie pour l&apos;envoyer.</Alert>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{m.subject}</h1>
          <p className="mt-1 text-sm text-muted">
            À : {m.to_email}
            {contact && m.contact_id && <> · <Link href={`/contacts/${m.contact_id}`} className="text-primary hover:underline">{contact.first_name} {contact.last_name}</Link></>}
            {campaign && m.campaign_id && <> · campagne <Link href={`/campaigns/${m.campaign_id}`} className="text-primary hover:underline">{campaign.name}</Link></>}
          </p>
        </div>
        {m.status === "sent" ? (
          <p className="flex items-center gap-1.5 text-sm font-medium text-success"><CheckCircle2 size={16} /> Envoyé le {fmt.format(new Date(m.sent_at!))}</p>
        ) : (
          <div className="flex items-center gap-2">
            {!editing && <Link href={`/emails/${m.id}?edit=1`} className="pf-btn-secondary py-2">Modifier</Link>}
            <DeleteButton label="Supprimer" confirmText="Supprimer ce brouillon ?" onDelete={deleteEmail.bind(null, m.id)} />
          </div>
        )}
      </div>

      {editing ? (
        <div className="pf-card p-5">
          <EmailComposer {...await composerData(ctx)} initial={{ id: m.id, contactId: m.contact_id, to: m.to_email, subject: m.subject, body: m.body, templateId: m.template_id }} />
        </div>
      ) : (
        <>
          <article className="pf-card whitespace-pre-wrap p-6 text-sm leading-relaxed">{m.body}</article>
          {m.status === "draft" && <EmailActions id={m.id} to={m.to_email} subject={m.subject} body={m.body} />}
        </>
      )}
    </div>
  );
}
