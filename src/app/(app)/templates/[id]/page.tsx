import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { deleteTemplate } from "@/app/(app)/module-actions";
import { TemplateForm } from "@/components/modules/template-form";
import { DeleteButton } from "@/components/crm/delete-button";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Modèle" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function TemplatePage({ params, searchParams }: PageProps<"/templates/[id]">) {
  const ctx = await requireContext();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: t } = await supabase.from("email_templates").select("id, name, category, subject, body").eq("id", id).eq("org_id", ctx.org.id).maybeSingle();
  if (!t) notFound();
  return (
    <div className="space-y-6">
      <Link href="/templates" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Modèles</Link>
      {sp.created && <Alert tone="success">Modèle créé.</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t.name}</h1>
        <div className="flex items-center gap-2">
          <Link href={`/emails/new?template=${t.id}`} className="pf-btn-secondary py-2"><Mail size={15} /> Utiliser pour un e-mail</Link>
          <DeleteButton label="Supprimer" confirmText={`Supprimer le modèle « ${t.name} » ?`} onDelete={deleteTemplate.bind(null, t.id)} />
        </div>
      </div>
      <TemplateForm initial={t} sender={{ name: ctx.profile.fullName, org: ctx.org.name }} />
    </div>
  );
}
