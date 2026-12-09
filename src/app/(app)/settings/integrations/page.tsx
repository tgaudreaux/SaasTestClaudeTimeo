import type { Metadata } from "next";
import { Mail, ShieldCheck } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { getIntegrationStatuses } from "@/lib/integrations/store";
import { PROVIDER_IDS, PROVIDERS } from "@/lib/integrations/providers";
import { IntegrationCard, type IntegrationView } from "@/components/search/integration-card";

export const metadata: Metadata = { title: "Intégrations" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;
// Les recherches auprès des fournisseurs peuvent prendre plusieurs secondes.
export const maxDuration = 60;

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

function usage(meta: Record<string, unknown>): string | null {
  const s = meta.searches as { used?: number; available?: number } | null | undefined;
  const v = meta.verifications as { used?: number; available?: number } | null | undefined;
  if (!s && !v) return null;
  const part = (label: string, x?: { used?: number; available?: number } | null) =>
    x && typeof x.available === "number" ? `${label} : ${x.used ?? 0} / ${x.available}` : null;
  return [part("Recherches utilisées", s), part("Vérifications utilisées", v)].filter(Boolean).join(" · ") || null;
}

export default async function IntegrationsPage() {
  const ctx = await requireContext();
  const statuses = await getIntegrationStatuses(ctx.org.id);
  const items: IntegrationView[] = PROVIDER_IDS.map((p) => ({
    provider: p,
    ...PROVIDERS[p],
    configured: statuses[p].configured,
    keyHint: statuses[p].keyHint,
    status: statuses[p].status,
    message: statuses[p].message,
    checkedAt: statuses[p].checkedAt ? fmt.format(new Date(statuses[p].checkedAt!)) : null,
    usage: usage(statuses[p].meta),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Intégrations</h1>
        <p className="mt-1 text-sm text-muted">Connectez les fournisseurs de données utilisés par la recherche de contacts.</p>
      </div>
      <div className="flex gap-3 rounded-xl border border-line bg-surface p-4 text-sm text-muted">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-success" />
        <p>
          Chaque clé est <strong className="text-ink">testée auprès du fournisseur avant d&apos;être enregistrée</strong>, puis chiffrée sur le serveur.
          Elle n&apos;est jamais renvoyée au navigateur ni publiée sur GitHub. Seule la fin de la clé est affichée.
        </p>
      </div>
      <div className="space-y-4">
        {items.map((item) => <IntegrationCard key={item.provider} item={item} canEdit={ctx.role === "admin"} />)}
      </div>
      <section className="pf-card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Mail size={16} /> Messagerie (Gmail, Microsoft 365)</h2>
        <p className="mt-1 text-sm text-muted">
          L&apos;envoi direct depuis Prospect Flow nécessite une application OAuth Google ou Microsoft : ce sera l&apos;étape suivante.
          En attendant, le module E-mails prépare vos messages et les ouvre dans votre propre messagerie.
        </p>
      </section>
    </div>
  );
}
