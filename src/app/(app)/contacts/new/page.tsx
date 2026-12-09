import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { getMemberOptions } from "@/lib/crm/members";
import { ContactForm } from "@/components/crm/contact-form";

export const metadata: Metadata = { title: "Nouveau contact" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function NewContactPage({ searchParams }: PageProps<"/contacts/new">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: companies }, members] = await Promise.all([
    supabase.from("companies").select("id, name").eq("org_id", ctx.org.id).order("name").limit(1000),
    getMemberOptions(ctx.org.id),
  ]);
  const preset = typeof sp.company === "string" && companies?.some((c) => c.id === sp.company) ? sp.company : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={preset ? `/companies/${preset}` : "/contacts"} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} /> {preset ? "Retour à l'entreprise" : "Contacts"}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Nouveau contact</h1>
      <div className="pf-card p-6">
        <ContactForm members={members} companies={companies ?? []} initial={{ company_id: preset, owner_id: ctx.user.id }} />
      </div>
    </div>
  );
}
