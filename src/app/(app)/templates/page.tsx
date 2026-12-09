import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABELS, type TemplateCategory } from "@/lib/modules/constants";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Modèles d'e-mails" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function TemplatesPage({ searchParams }: PageProps<"/templates">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("email_templates").select("id, name, category, subject, body, updated_at").eq("org_id", ctx.org.id).order("name");
  const rows = data ?? [];

  return (
    <div className="space-y-6">
      {sp.deleted && <Alert tone="success">Le modèle a été supprimé.</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Modèles d&apos;e-mails</h1>
          <p className="mt-1 text-sm text-muted">Des messages réutilisables, personnalisés automatiquement pour chaque contact.</p>
        </div>
        <Link href="/templates/new" className="pf-btn-primary"><Plus size={16} /> Nouveau modèle</Link>
      </div>
      {rows.length === 0 ? (
        <div className="pf-card flex flex-col items-center px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary"><FileText size={22} /></span>
          <h2 className="mt-4 font-semibold">Aucun modèle pour le moment</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">Créez votre premier message type : premier contact, relance, prise de rendez-vous…</p>
          <Link href="/templates/new" className="pf-btn-primary mt-5"><Plus size={16} /> Créer un modèle</Link>
        </div>
      ) : (
        TEMPLATE_CATEGORIES.filter((c) => rows.some((r) => r.category === c)).map((c) => (
          <section key={c} className="space-y-3">
            <h2 className="text-sm font-semibold text-muted">{TEMPLATE_CATEGORY_LABELS[c as TemplateCategory]}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rows.filter((r) => r.category === c).map((t) => (
                <Link key={t.id} href={`/templates/${t.id}`} className="pf-card block p-4 transition hover:border-primary/40">
                  <p className="font-medium">{t.name}</p>
                  <p className="mt-1 truncate text-sm text-muted">{t.subject}</p>
                  <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs text-muted/80">{t.body}</p>
                </Link>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
