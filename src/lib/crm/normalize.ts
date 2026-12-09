/** Fonctions de nettoyage des coordonnées (pures, testées). */

export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  if (email.length > 254) return null;
  return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email) ? email : null;
}

/** Garde uniquement les chiffres (et un « + » initial). « 00 » devient « + ». */
export function normalizePhone(input: string): string | null {
  let s = input.trim().replace(/[\s.\-()/]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  // Numéro français saisi avec le préfixe international et le 0 : +33 (0)6… → +336…
  s = s.replace(/^\+33\(?0\)?/, "+33");
  return /^\+?[0-9]{6,15}$/.test(s) ? s : null;
}

/** Affichage lisible : +33 6 12 34 56 78 / 06 12 34 56 78. */
export function formatPhone(phone: string): string {
  if (/^\+33[1-9][0-9]{8}$/.test(phone)) {
    const n = phone.slice(3);
    return `+33 ${n[0]} ${n.slice(1).match(/.{2}/g)!.join(" ")}`;
  }
  if (/^0[1-9][0-9]{8}$/.test(phone)) return phone.match(/.{2}/g)!.join(" ");
  return phone;
}

/** Extrait un nom de domaine d'une saisie libre (« https://www.exemple.fr/contact » → « exemple.fr »). */
export function extractDomain(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "");
  s = s.split(/[/?#:]/)[0];
  if (s.includes("@")) s = s.split("@").pop()!;
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) && !s.startsWith(".") && !s.includes("..") ? s : null;
}

/** Normalise une URL de site Internet (ajoute https:// si besoin). */
export function normalizeWebsite(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString().replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}

/** N'accepte que les profils LinkedIn (https://www.linkedin.com/…). */
export function normalizeLinkedin(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const withScheme = /^https?:\/\//i.test(s) ? s.replace(/^http:/i, "https:") : `https://${s}`;
  try {
    const url = new URL(withScheme);
    if (!/^([a-z]{2,3}\.)?linkedin\.com$/.test(url.hostname)) return null;
    return `https://${url.hostname}${url.pathname}`.replace(/\/$/, "");
  } catch {
    return null;
  }
}

/** Nettoie un terme de recherche pour un filtre PostgREST (retire les caractères de syntaxe). */
export function searchTerm(input: unknown): string {
  return typeof input === "string" ? input.replace(/[,()*%\\:"']/g, " ").trim().slice(0, 80) : "";
}
