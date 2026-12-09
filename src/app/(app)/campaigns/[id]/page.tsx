import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getMemberOptions } from "@/lib/crm/members";
import { MEMBER_STATUS_LABELS, MEMBER_STATUSES } from "@/lib/modules/constants";
import { deleteCampaign } from "@/app/(app)/module-actions";
import { AddMembersForm, CampaignForm, GenerateDraftsButton, MemberControls } from "@/components/modules/campaign";
import { DeleteButton } from "@/components/crm/delete-button";

export const metadata: Metadata = { title: "Campagne" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function CampaignPage({ params }: PageProps<"/campaigns/[id]">) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: campaign } = await supabase.from("campaigns").select("id, name, description, template_id, status").eq("id", id).eq("org_id", ctx.org.id).maybeSingle();
  if (!campaign) notFound();
  const [{ data: rows }, { data: templates }, { data: companies }, members, { data: drafts }] = await Promise.all([
    supabase
      .from("campaign_members")
      .select("id, status, contact_id, contacts(first_name, last_name, companies(name), contact_emails(email, is_primary))")
      .eq("campaign_id", id)
      .order("added_at")
      .limit(1000),
    supabase.from("email_templates").select("id, name").eq("org_id", ctx.org.id).order("name"),
    supabase.from("companies").select("id, name").eq("org_id", ctx.org.id).order("name").limit(1000),
    getMemberOptions(ctx.org.id),
    supabase.from("email_messages").select("id, contact_id").eq("campaign_id", id).eq("status", "draft"),
  ]);
  const list = rows ?? [];
  const draftFor = new Map((drafts ?? []).map((d) => [d.contact_id, d.id]));
  const counts = MEMBER_STATUSES.map((s) => ({ s, n: list.filter((r) => r.status === s).length }));

  return (
    <div className="space-y-6">
      <Link href="/campaigns" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Campagnes</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}</h1>
        <DeleteButton label="Supprimer" confirmText={`Supprimer la campagne « ${campaign.name} » ? Les brouillons déjà préparés sont conservés.`} onDelete={deleteCampaign.bind(null, campaign.id)} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {counts.map(({ s, n }) => (
          <div key={s} className="pf-card p-3">
            <p className="text-xs text-muted">{MEMBER_STATUS_LABELS[s]}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{n}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="pf-card p-5">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-sm font-semibold">Destinataires ({list.length})</h2>
              <GenerateDraftsButton campaignId={campaign.id} pendingCount={counts.find((c) => c.s === "pending")!.n} hasTemplate={Boolean(campaign.template_id)} />
            </div>
            {list.length ? (
              <ul className="divide-y divide-line">
                {list.map((r) => {
                  const c = r.contacts as unknown as { first_name: string; last_name: string; companies: { name: string } | null; contact_emails: { email: string; is_primary: boolean }[] } | null;
                  const name = c ? `${c.first_name} ${c.last_name}`.trim() : "Contact supprimé";
                  const email = c?.contact_emails.find((e) => e.is_primary)?.email ?? c?.contact_emails[0]?.email;
                  const draft = draftFor.get(r.contact_id);
                  return (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <Link href={`/contacts/${r.contact_id}`} className="font-medium hover:text-primary">{name}</Link>
                        <p className="text-xs text-muted">{[c?.companies?.name, email ?? "sans adresse e-mail"].filter(Boolean).join(" · ")}</p>
                      </div>
                      {draft && <Link href={`/emails/${draft}`} className="text-xs font-medium text-primary hover:underline">Ouvrir le brouillon</Link>}
                      <MemberControls id={r.id} status={r.status} name={name} />
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">Aucun destinataire. Ajoutez des contacts avec le formulaire ci-dessous.</p>}
          </section>
          <section className="pf-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Ajouter des destinataires</h2>
            <AddMembersForm campaignId={campaign.id} members={members} companies={companies ?? []} />
          </section>
        </div>
        <aside className="pf-card h-fit p-5">
          <h2 className="mb-3 text-sm font-semibold">Réglages</h2>
          <CampaignForm initial={campaign} templates={templates ?? []} />
          <p className="mt-4 text-xs text-muted">
            Déroulé : ajoutez les destinataires → préparez les brouillons (personnalisés avec le modèle) → ouvrez chacun dans votre messagerie et envoyez-le →
            confirmez l&apos;envoi. Marquez « A répondu » quand un contact vous répond.
          </p>
        </aside>
      </div>
    </div>
  );
}
