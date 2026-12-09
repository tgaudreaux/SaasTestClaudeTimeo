import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { getMemberOptions } from "@/lib/crm/members";
import { CompanyForm } from "@/components/crm/company-form";

export const metadata: Metadata = { title: "Nouvelle entreprise" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function NewCompanyPage() {
  const ctx = await requireContext();
  const members = await getMemberOptions(ctx.org.id);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/companies" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Entreprises</Link>
      <h1 className="text-2xl font-semibold tracking-tight">Nouvelle entreprise</h1>
      <div className="pf-card p-6">
        <CompanyForm members={members} initial={{ owner_id: ctx.user.id }} />
      </div>
    </div>
  );
}
