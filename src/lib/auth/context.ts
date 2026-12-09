import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { MemberRole } from "./roles";

export type AppContext = {
  user: { id: string; email: string };
  profile: { fullName: string; mustChangePassword: boolean };
  org: { id: string; name: string; appName: string };
  role: MemberRole;
};

/**
 * Charge l'utilisateur connecté, son profil et son entreprise active.
 * Le résultat est mis en cache pendant un rendu (React cache).
 */
export const getContext = cache(async (): Promise<AppContext | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, must_change_password, default_org_id")
    .eq("id", auth.user.id)
    .single();
  if (!profile) return null;

  // RLS : seules les adhésions de l'utilisateur à SES entreprises sont visibles.
  const { data: memberships } = await supabase
    .from("organization_members")
    .select("role, status, org_id, organizations(id, name, app_name)")
    .eq("user_id", auth.user.id)
    .eq("status", "active");

  const list = memberships ?? [];
  const membership =
    list.find((m) => m.org_id === profile.default_org_id) ?? list[0] ?? null;
  const org = membership?.organizations as unknown as
    | { id: string; name: string; app_name: string }
    | null;
  if (!membership || !org) return null;

  return {
    user: { id: auth.user.id, email: auth.user.email ?? "" },
    profile: { fullName: profile.full_name, mustChangePassword: profile.must_change_password },
    org: { id: org.id, name: org.name, appName: org.app_name },
    role: membership.role as MemberRole,
  };
});

/** Exige un utilisateur connecté, membre actif d'une entreprise. */
export async function requireContext(opts?: { allowPasswordChange?: boolean }) {
  const ctx = await getContext();
  if (!ctx) redirect("/login?error=no_access");
  if (ctx.profile.mustChangePassword && !opts?.allowPasswordChange) redirect("/change-password");
  return ctx;
}

/** Exige un rôle précis (ex. administrateur). */
export async function requireRole(roles: MemberRole[]) {
  const ctx = await requireContext();
  if (!roles.includes(ctx.role)) redirect("/dashboard?error=forbidden");
  return ctx;
}

/** Pour les actions serveur : lève une erreur explicite au lieu de rediriger. */
export async function assertRole(roles: MemberRole[]) {
  const ctx = await getContext();
  if (!ctx || ctx.profile.mustChangePassword) throw new Error("Session expirée. Reconnectez-vous.");
  if (!roles.includes(ctx.role)) throw new Error("Action réservée aux administrateurs.");
  return ctx;
}
