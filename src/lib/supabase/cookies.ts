import type { CookieOptions } from "@supabase/ssr";

/** Cookie indiquant si l'utilisateur a coché « Rester connecté ». */
export const REMEMBER_COOKIE = "pf_remember";

/**
 * Sans « Rester connecté », les cookies de session deviennent des cookies de
 * navigateur : ils disparaissent à la fermeture du navigateur.
 */
export function applyRemember(options: CookieOptions, remember: boolean): CookieOptions {
  const secure = process.env.NODE_ENV === "production";
  const base: CookieOptions = { ...options, httpOnly: options.httpOnly, sameSite: "lax", secure };
  if (remember) return base;
  // Une suppression de cookie (maxAge 0) doit rester une suppression.
  if (options.maxAge === 0) return base;
  const rest = { ...base };
  delete rest.maxAge;
  delete rest.expires;
  return rest;
}
