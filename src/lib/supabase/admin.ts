import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * Client « administrateur » utilisant la clé secrète.
 * ⚠️ Contourne les politiques RLS : à n'utiliser que côté serveur, APRÈS avoir
 * vérifié les droits de l'utilisateur dans le code.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Variable d'environnement manquante : SUPABASE_SECRET_KEY");
  return createClient(publicEnv.supabaseUrl, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
