import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { publicEnv } from "@/lib/env";
import { REMEMBER_COOKIE, applyRemember } from "./cookies";

/**
 * Client Supabase côté serveur, agissant AU NOM de l'utilisateur connecté.
 * Toutes les requêtes passent par les politiques RLS.
 */
export async function createClient(opts?: { remember?: boolean }) {
  const cookieStore = await cookies();
  // La bibliothèque Supabase lit l'horloge (expiration de session) : calcul à chaque requête.
  await io();
  const remember = opts?.remember ?? cookieStore.get(REMEMBER_COOKIE)?.value === "1";

  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, applyRemember(options, remember)),
          );
        } catch {
          // Appelé depuis un Server Component : le proxy se charge du rafraîchissement.
        }
      },
    },
  });
}
