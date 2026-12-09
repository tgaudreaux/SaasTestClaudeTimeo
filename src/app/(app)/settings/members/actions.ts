"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { generatePassword } from "@/lib/password";
import { isRole } from "@/lib/auth/roles";
import { audit } from "@/lib/audit";

export type MemberState = { error?: string; created?: { email: string; password: string } } | undefined;

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  full_name: z.string().trim().min(2, "Indiquez le nom complet.").max(120),
  role: z.enum(["admin", "manager", "sales"], { message: "Rôle invalide." }),
});

/** Ajoute un membre : crée son compte avec un mot de passe provisoire affiché une seule fois. */
export async function createMember(_prev: MemberState, formData: FormData): Promise<MemberState> {
  let ctx;
  try {
    ctx = await assertRole(["admin"]);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, full_name, role } = parsed.data;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) return { error: "Un compte utilise déjà cette adresse e-mail." };

  const password = generatePassword();
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (created.error || !created.data.user) {
    return { error: "Impossible de créer le compte. Vérifiez l'adresse et réessayez." };
  }
  const userId = created.data.user.id;

  const member = await admin
    .from("organization_members")
    .insert({ org_id: ctx.org.id, user_id: userId, role, invited_by: ctx.user.id });
  if (member.error) {
    await admin.auth.admin.deleteUser(userId); // pas de compte orphelin
    return { error: "Impossible de rattacher le membre à l'entreprise." };
  }
  await admin.from("profiles").update({ default_org_id: ctx.org.id, must_change_password: true }).eq("id", userId);
  await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "member.created", entity: "user", entityId: userId, metadata: { email, role } });

  revalidatePath("/settings/members");
  return { created: { email, password } };
}

/** Vérifie que le membre ciblé appartient bien à l'entreprise de l'administrateur. */
async function loadTarget(memberId: string) {
  const ctx = await assertRole(["admin"]);
  if (!z.string().uuid().safeParse(memberId).success) throw new Error("Identifiant invalide");
  const admin = createAdminClient();
  const { data: target } = await admin
    .from("organization_members")
    .select("id, user_id, role, status, org_id")
    .eq("id", memberId)
    .eq("org_id", ctx.org.id) // isolation : jamais un membre d'une autre entreprise
    .single();
  if (!target) throw new Error("Membre introuvable");
  if (target.user_id === ctx.user.id) throw new Error("Vous ne pouvez pas modifier votre propre compte ici.");
  return { ctx, admin, target };
}

export async function changeRole(memberId: string, role: string): Promise<{ error?: string }> {
  try {
    if (!isRole(role)) return { error: "Rôle invalide." };
    const { ctx, admin, target } = await loadTarget(memberId);
    await admin.from("organization_members").update({ role }).eq("id", target.id);
    await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "member.role_changed", entity: "user", entityId: target.user_id, metadata: { from: target.role, to: role } });
    revalidatePath("/settings/members");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function setMemberStatus(memberId: string, active: boolean): Promise<{ error?: string }> {
  try {
    const { ctx, admin, target } = await loadTarget(memberId);
    await admin.from("organization_members").update({ status: active ? "active" : "disabled" }).eq("id", target.id);
    // Bloque (ou débloque) aussi la connexion au niveau de Supabase Auth.
    await admin.auth.admin.updateUserById(target.user_id, { ban_duration: active ? "none" : "876000h" });
    await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: active ? "member.enabled" : "member.disabled", entity: "user", entityId: target.user_id });
    revalidatePath("/settings/members");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function resetMemberPassword(memberId: string): Promise<{ error?: string; password?: string }> {
  try {
    const { ctx, admin, target } = await loadTarget(memberId);
    const password = generatePassword();
    const res = await admin.auth.admin.updateUserById(target.user_id, { password });
    if (res.error) return { error: "Impossible de régénérer le mot de passe." };
    await admin.from("profiles").update({ must_change_password: true }).eq("id", target.user_id);
    await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "member.password_reset", entity: "user", entityId: target.user_id });
    return { password };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
