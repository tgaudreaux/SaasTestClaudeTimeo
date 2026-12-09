import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { TemplateForm } from "@/components/modules/template-form";

export const metadata: Metadata = { title: "Nouveau modèle" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function NewTemplatePage() {
  const ctx = await requireContext();
  return (
    <div className="space-y-6">
      <Link href="/templates" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Modèles</Link>
      <h1 className="text-2xl font-semibold tracking-tight">Nouveau modèle</h1>
      <TemplateForm sender={{ name: ctx.profile.fullName, org: ctx.org.name }} />
    </div>
  );
}
