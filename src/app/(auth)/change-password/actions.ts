"use server";

import { redirect } from "next/navigation";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getContext } from "@/lib/auth/context";
import { passwordIssues } from "@/lib/password";
import { publicEnv } from "@/lib/env";
import { audit } from "@/lib/audit";
import { isRecoverySession } from "@/lib/auth/recovery";

export type ChangeState = { error?: string } | undefined;

export async function changePassword(_prev: ChangeState, formData: FormData): Promise<ChangeState> {
  const ctx = await getContext();
  if (!ctx) redirect("/login");

  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const issues = passwordIssues(password);
  if (issues.length) return { error: `Le mot de passe doit contenir ${issues.join(", ")}.` };
  if (password !== confirm) return { error: "Les deux mots de passe ne correspondent pas." };

  // Pour un changement volontaire, on redemande le mot de passe actuel.
  const needsCurrent = !ctx.profile.mustChangePassword && !(await isRecoverySession());
  if (needsCurrent) {
    const check = createPlainClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await check.auth.signInWithPassword({ email: ctx.user.email, password: current });
    if (error) return { error: "Le mot de passe actuel est incorrect." };
    await check.auth.signOut({ scope: "local" });
  }
  if (current && current === password) return { error: "Le nouveau mot de passe doit être différent de l'actuel." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "Le nouveau mot de passe doit être différent de l'actuel." };
    if (error.code === "weak_password") return { error: "Ce mot de passe est trop faible. Choisissez-en un plus long et plus varié." };
    return { error: "Impossible de modifier le mot de passe pour le moment. Réessayez." };
  }

  await createAdminClient().from("profiles").update({ must_change_password: false }).eq("id", ctx.user.id);
  await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "auth.password_changed" });

  redirect("/dashboard?notice=password_changed");
}
