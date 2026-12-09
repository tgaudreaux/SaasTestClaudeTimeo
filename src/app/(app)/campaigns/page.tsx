import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { CAMPAIGN_STATUS_LABELS, type CampaignStatus } from "@/lib/modules/constants";
import { CampaignForm } from "@/components/modules/campaign";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Campagnes" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function CampaignsPage({ searchParams }: PageProps<"/campaigns">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: campaigns }, { data: templates }] = await Promise.all([
    supabase.from("campaigns").select("id, name, description, status, created_at, email_templates(name), campaign_members(status)").eq("org_id", ctx.org.id).order("created_at", { ascending: false }),
    supabase.from("email_templates").select("id, name").eq("org_id", ctx.org.id).order("name"),
  ]);

  return (
    <div className="space-y-6">
      {sp.deleted && <Alert tone="success">Campagne supprimée.</Alert>}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Campagnes</h1>
        <p className="mt-1 text-sm text-muted">Regroupez des contacts, préparez un e-mail personnalisé pour chacun et suivez les envois et les réponses.</p>
      </div>
      <section className="pf-card p-5">
        <h2 className="mb-3 text-sm font-semibold">Nouvelle campagne</h2>
        <CampaignForm templates={templates ?? []} />
      </section>
      {campaigns?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {campaigns.map((c) => {
            const m = (c.campaign_members as { status: string }[]) ?? [];
            const count = (s: string) => m.filter((x) => x.status === s).length;
            const tpl = c.email_templates as unknown as { name: string } | null;
            return (
              <Link key={c.id} href={`/campaigns/${c.id}`} className="pf-card block p-5 transition hover:border-primary/40">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium">{c.name}</p>
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">{CAMPAIGN_STATUS_LABELS[c.status as CampaignStatus]}</span>
                </div>
                <p className="mt-1 text-xs text-muted">{tpl ? `Modèle : ${tpl.name}` : "Aucun modèle choisi"}</p>
                <p className="mt-3 text-sm">{m.length} destinataire{m.length > 1 ? "s" : ""} · {count("sent") + count("replied")} envoyé{count("sent") + count("replied") > 1 ? "s" : ""} · {count("replied")} réponse{count("replied") > 1 ? "s" : ""}</p>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="pf-card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary"><Megaphone size={22} /></span>
          <h2 className="mt-4 font-semibold">Aucune campagne</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">Créez votre première campagne avec le formulaire ci-dessus.</p>
        </div>
      )}
    </div>
  );
}
