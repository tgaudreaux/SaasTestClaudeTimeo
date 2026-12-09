import "server-only";
import { createClient } from "@/lib/supabase/server";

export type MemberOption = { id: string; name: string };

/** Membres actifs de l'entreprise (pour l'attribution des prospects). */
export async function getMemberOptions(orgId: string): Promise<MemberOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("user_id, profiles!organization_members_user_id_fkey(full_name, email)")
    .eq("org_id", orgId)
    .eq("status", "active");
  return (data ?? [])
    .map((m) => {
      const p = m.profiles as unknown as { full_name: string; email: string };
      return { id: m.user_id as string, name: p.full_name || p.email };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
