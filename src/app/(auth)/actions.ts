"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { REMEMBER_COOKIE } from "@/lib/supabase/cookies";
import { isLoginBlocked, recordLoginAttempt, WINDOW_MINUTES } from "@/lib/auth/rate-limit";
import { safeNext } from "@/lib/auth/safe-redirect";
import { clientIp } from "@/lib/request";
import { publicEnv } from "@/lib/env";
import { audit } from "@/lib/audit";

export type FormState = { error?: string; success?: string; email?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
  password: z.string().min(1, "Veuillez saisir votre mot de passe.").max(128),
  remember: z.literal("on").optional(),
  next: z.string().optional(),
});

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  const { password, next } = parsed.data;
  const remember = parsed.data.remember === "on";
  const ip = await clientIp();

  if (await isLoginBlocked(parsed.data.email, ip)) {
    return {
      error: `Trop de tentatives échouées. Par sécurité, réessayez dans ${WINDOW_MINUTES} minutes ou utilisez « Mot de passe oublié ».`,
      email,
    };
  }

  const supabase = await createClient({ remember });
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password });

  if (error || !data.user) {
    await recordLoginAttempt(parsed.data.email, ip, false);
    if (error?.code === "user_banned") {
      return { error: "Ce compte a été désactivé. Contactez l'administrateur de votre entreprise.", email };
    }
    if (error?.status && error.status >= 500) {
      return { error: "Le service d'authentification est momentanément indisponible. Réessayez dans un instant.", email };
    }
    // Message volontairement identique pour un e-mail inconnu ou un mauvais mot de passe.
    return { error: "Adresse e-mail ou mot de passe incorrect.", email };
  }

  // Le compte doit appartenir à une entreprise active.
  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("org_id")
    .eq("user_id", data.user.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();
  if (membershipError) {
    // Visible dans les journaux du serveur (ex. Vercel > Logs) : souvent un problème de droits SQL.
    console.error("[login] lecture des adhésions impossible :", membershipError.code, membershipError.message);
  }
  if (!membership) {
    await supabase.auth.signOut();
    return { error: "Votre compte n'est rattaché à aucune entreprise active. Contactez votre administrateur.", email };
  }

  await recordLoginAttempt(parsed.data.email, ip, true);
  await audit({ orgId: membership.org_id, userId: data.user.id, action: "auth.login", metadata: { ip } });

  const cookieStore = await cookies();
  cookieStore.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });

  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("must_change_password")
    .eq("id", data.user.id)
    .single();

  redirect(profile?.must_change_password ? "/change-password" : safeNext(next));
}

const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.") });

export async function forgotPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.siteUrl}/auth/callback?next=/change-password`,
  });
  if (error && error.status === 429) {
    return { error: "Une demande vient déjà d'être envoyée. Patientez quelques instants avant de réessayer." };
  }
  if (error) console.error("[forgotPassword]", error.code, error.message);

  // Même message que le compte existe ou non (on ne révèle pas quels e-mails sont inscrits).
  return {
    success:
      "Si un compte correspond à cette adresse, un e-mail contenant un lien de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables.",
  };
}

export async function logout() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  await supabase.auth.signOut();
  if (data.user) await audit({ orgId: null, userId: data.user.id, action: "auth.logout" });
  (await cookies()).delete(REMEMBER_COOKIE);
  redirect("/login?logged_out=1");
}
