/** Petites aides pour lire un formulaire côté serveur. */
export function text(form: FormData, key: string, max = 500): string | null {
  const v = form.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

export function uuidOrNull(form: FormData, key: string): string | null {
  const v = text(form, key, 40);
  return v && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

export function dateOrNull(form: FormData, key: string): string | null {
  const v = text(form, key, 10);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

export type ActionResult = { error?: string; ok?: boolean; duplicate?: { label: string; href: string } };

/** Traduit les erreurs PostgreSQL les plus courantes en message compréhensible. */
export function dbError(error: { code?: string; message?: string } | null, fallback = "L'enregistrement a échoué. Réessayez."): string {
  if (!error) return fallback;
  if (error.code === "23505") return "Cette information existe déjà.";
  if (error.code === "23514") return "Une des valeurs saisies n'est pas valide.";
  if (error.code === "23503") return "L'élément lié n'existe pas ou n'appartient pas à votre entreprise.";
  if (error.code === "42501") return "Vous n'avez pas les droits nécessaires pour cette action.";
  return fallback;
}
