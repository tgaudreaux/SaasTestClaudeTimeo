import type { Metadata } from "next";
import Link from "next/link";
import { Info, Mail, PenLine } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "E-mails" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

export default async function EmailsPage({ searchParams }: PageProps<"/emails">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const tab = sp.tab === "sent" ? "sent" : "draft";
  const supabase = await createClient();
  const [{ data }, drafts, sent] = await Promise.all([
    supabase
      .from("email_messages")
      .select("id, to_email, subject, status, sent_at, created_at, contact_id, contacts(first_name, last_name), campaigns(name)")
      .eq("org_id", ctx.org.id)
      .eq("status", tab)
      .order(tab === "sent" ? "sent_at" : "created_at", { ascending: false })
      .limit(200),
    supabase.from("email_messages").select("id", { count: "exact", head: true }).eq("org_id", ctx.org.id).eq("status", "draft"),
    supabase.from("email_messages").select("id", { count: "exact", head: true }).eq("org_id", ctx.org.id).eq("status", "sent"),
  ]);
  const rows = data ?? [];

  return (
    <div className="space-y-6">
      {sp.deleted && <Alert tone="success">Brouillon supprimé.</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">E-mails</h1>
          <p className="mt-1 text-sm text-muted">Préparez des messages personnalisés et gardez la trace de vos envois.</p>
        </div>
        <Link href="/emails/new" className="pf-btn-primary"><PenLine size={16} /> Nouvel e-mail</Link>
      </div>

      <div className="flex gap-3 rounded-xl border border-line bg-surface p-4 text-sm text-muted">
        <Info size={18} className="mt-0.5 shrink-0 text-primary" />
        <p>
          Prospect Flow n&apos;envoie <strong className="text-ink">aucun e-mail automatiquement</strong>. Le bouton « Ouvrir dans ma messagerie » prépare le message dans
          votre logiciel habituel (Outlook, Mail, Gmail…) : c&apos;est vous qui cliquez sur Envoyer, puis vous confirmez ici l&apos;envoi pour l&apos;historique.
          L&apos;envoi direct via Gmail ou Microsoft 365 sera ajouté avec la connexion de votre messagerie.
        </p>
      </div>

      <nav className="flex gap-1 border-b border-line" aria-label="Dossiers">
        {[["draft", `Brouillons (${drafts.count ?? 0})`], ["sent", `Envoyés (${sent.count ?? 0})`]].map(([id, label]) => (
          <Link key={id} href={`/emails?tab=${id}`} aria-current={tab === id ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 pb-2.5 text-sm ${tab === id ? "border-primary font-medium text-primary" : "border-transparent text-muted hover:text-ink"}`}>
            {label}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="pf-card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary"><Mail size={22} /></span>
          <h2 className="mt-4 font-semibold">{tab === "draft" ? "Aucun brouillon" : "Aucun envoi enregistré"}</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">Préparez un e-mail depuis une fiche contact, une campagne ou le bouton « Nouvel e-mail ».</p>
        </div>
      ) : (
        <div className="pf-card divide-y divide-line">
          {rows.map((m) => {
            const c = m.contacts as unknown as { first_name: string; last_name: string } | null;
            const camp = m.campaigns as unknown as { name: string } | null;
            return (
              <Link key={m.id} href={`/emails/${m.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm hover:bg-surface-2/60">
                <span className="w-48 truncate font-medium">{c ? `${c.first_name} ${c.last_name}` : m.to_email}</span>
                <span className="min-w-0 flex-1 truncate">{m.subject}</span>
                {camp && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">{camp.name}</span>}
                <span className="text-xs text-muted">{fmt.format(new Date(m.status === "sent" && m.sent_at ? m.sent_at : m.created_at))}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
