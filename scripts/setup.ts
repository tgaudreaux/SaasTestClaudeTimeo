/**
 * PROSPECT FLOW — Script de configuration initiale
 *
 * Crée (si besoin) :
 *   - une entreprise de démonstration,
 *   - un compte administrateur avec un mot de passe provisoire ALÉATOIRE.
 *
 * Utilisation :
 *   npm run setup                         → crée l'admin s'il n'existe pas
 *   npm run setup -- --reset-password     → génère un nouveau mot de passe provisoire
 *   npm run setup -- --email moi@societe.fr --org "Ma Société"
 *
 * Le mot de passe n'est affiché qu'une fois dans le terminal : il n'est écrit nulle part.
 */
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { generatePassword } from "../src/lib/password";

loadEnvConfig(process.cwd());

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const EMAIL = (arg("email") ?? "admin@demo.prospectflow.test").toLowerCase();
const ORG_NAME = arg("org") ?? "Entreprise Démo";
const FULL_NAME = arg("name") ?? "Administrateur Démo";
const RESET = process.argv.includes("--reset-password");

const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "entreprise";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY doivent être définis dans .env.local");
  }
  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1. Entreprise de démonstration
  const slug = slugify(ORG_NAME);
  let { data: org } = await db.from("organizations").select("id, name").eq("slug", slug).maybeSingle();
  if (!org) {
    const created = await db.from("organizations").insert({ name: ORG_NAME, slug }).select("id, name").single();
    if (created.error) throw created.error;
    org = created.data;
    console.log(`✔ Entreprise créée : ${org.name}`);
  } else {
    console.log(`• Entreprise existante : ${org.name}`);
  }

  // 2. Compte administrateur
  const password = generatePassword();
  const { data: existing } = await db.from("profiles").select("id").eq("email", EMAIL).maybeSingle();
  let userId: string;
  let passwordShown = true;

  if (!existing) {
    const created = await db.auth.admin.createUser({
      email: EMAIL,
      password,
      email_confirm: true,
      user_metadata: { full_name: FULL_NAME },
    });
    if (created.error) throw created.error;
    userId = created.data.user.id;
    console.log(`✔ Administrateur créé : ${EMAIL}`);
  } else if (RESET) {
    userId = existing.id;
    const upd = await db.auth.admin.updateUserById(userId, { password, ban_duration: "none" });
    if (upd.error) throw upd.error;
    console.log(`✔ Nouveau mot de passe provisoire généré pour ${EMAIL}`);
  } else {
    userId = existing.id;
    passwordShown = false;
    console.log(`• L'administrateur ${EMAIL} existe déjà (mot de passe inchangé).`);
    console.log("  Pour en générer un nouveau : npm run setup -- --reset-password");
  }

  // 3. Rattachement à l'entreprise avec le rôle administrateur
  const member = await db
    .from("organization_members")
    .upsert({ org_id: org.id, user_id: userId, role: "admin", status: "active" }, { onConflict: "org_id,user_id" });
  if (member.error) throw member.error;

  const profileUpdate: Record<string, unknown> = { default_org_id: org.id };
  if (passwordShown) profileUpdate.must_change_password = true;
  const prof = await db.from("profiles").update(profileUpdate).eq("id", userId);
  if (prof.error) throw prof.error;

  await db.from("audit_logs").insert({
    org_id: org.id,
    user_id: userId,
    action: passwordShown ? "setup.admin_password_issued" : "setup.run",
    entity: "user",
    entity_id: userId,
  });

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  console.log("\n================ PROSPECT FLOW ================");
  console.log(`Adresse à ouvrir : ${site}`);
  console.log(`Identifiant      : ${EMAIL}`);
  console.log(`Mot de passe     : ${passwordShown ? password : "(inchangé)"}`);
  console.log("Rôle             : Administrateur");
  console.log(`Entreprise       : ${org.name}`);
  if (passwordShown) console.log("\n⚠ Mot de passe PROVISOIRE : il vous sera demandé de le changer à la 1re connexion.");
  console.log("===============================================\n");
}

main().catch((err) => {
  console.error("✖ Échec de la configuration :", err?.message ?? err);
  process.exit(1);
});
