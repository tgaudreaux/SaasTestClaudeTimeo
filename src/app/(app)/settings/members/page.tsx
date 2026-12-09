import type { Metadata } from "next";
import { requireContext } from "@/lib/auth/context";
import { AccessDenied } from "@/components/ui/access-denied";
import { createClient } from "@/lib/supabase/server";
import { MembersClient, type MemberRow } from "./members-client";

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export const metadata: Metadata = { title: "Membres de l'équipe" };

export default async function MembersPage() {
  const ctx = await requireContext();
  if (ctx.role !== "admin") return <AccessDenied />;
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("id, role, status, created_at, user_id, profiles!organization_members_user_id_fkey(full_name, email)")
    .eq("org_id", ctx.org.id)
    .order("created_at");

  const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });
  const rows: MemberRow[] = (data ?? []).map((m) => {
    const p = m.profiles as unknown as { full_name: string; email: string };
    return {
      id: m.id,
      fullName: p.full_name,
      email: p.email,
      role: m.role as MemberRow["role"],
      status: m.status as MemberRow["status"],
      isSelf: m.user_id === ctx.user.id,
      createdAt: fmt.format(new Date(m.created_at)),
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Membres de l&apos;équipe</h1>
        <p className="mt-1 text-sm text-muted">
          Gérez les accès de {ctx.org.name}. Administrateur : tous les droits · Responsable commercial : pilotage de l&apos;équipe · Commercial : sa propre prospection.
        </p>
      </div>
      <MembersClient rows={rows} />
    </div>
  );
}
