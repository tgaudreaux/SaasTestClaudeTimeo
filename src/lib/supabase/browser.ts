import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

/** Client Supabase côté navigateur (clé publique uniquement), utilisé pour téléverser des fichiers via une URL signée. */
export function createBrowserSupabase() {
  return createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabaseKey);
}
