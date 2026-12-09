/** Variables des modèles d'e-mails : {{prenom}}, {{entreprise}}… (fonctions pures, testées). */
export const TEMPLATE_VARIABLES = [
  { key: "prenom", label: "Prénom du contact" },
  { key: "nom", label: "Nom du contact" },
  { key: "nom_complet", label: "Prénom et nom" },
  { key: "poste", label: "Fonction" },
  { key: "entreprise", label: "Entreprise du contact" },
  { key: "site_entreprise", label: "Site de l'entreprise" },
  { key: "ville", label: "Ville de l'entreprise" },
  { key: "mon_nom", label: "Votre nom" },
  { key: "mon_entreprise", label: "Votre entreprise" },
] as const;

export type TemplateVars = Partial<Record<(typeof TEMPLATE_VARIABLES)[number]["key"], string | null>>;

/**
 * Remplace les variables connues et renseignées. Une variable vide ou inconnue
 * est laissée telle quelle et signalée : rien n'est inventé à la place.
 */
export function renderTemplate(text: string, vars: TemplateVars): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const out = text.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, raw: string) => {
    const key = raw.toLowerCase() as keyof TemplateVars;
    const value = vars[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    missing.add(raw.toLowerCase());
    return match;
  });
  return { text: out, missing: [...missing] };
}

export function contactVars(c: {
  first_name?: string | null; last_name?: string | null; job_title?: string | null;
  company?: { name?: string | null; website?: string | null; city?: string | null } | null;
}, sender: { name: string; org: string }): TemplateVars {
  return {
    prenom: c.first_name ?? null,
    nom: c.last_name ?? null,
    nom_complet: [c.first_name, c.last_name].filter(Boolean).join(" ") || null,
    poste: c.job_title ?? null,
    entreprise: c.company?.name ?? null,
    site_entreprise: c.company?.website ?? null,
    ville: c.company?.city ?? null,
    mon_nom: sender.name || null,
    mon_entreprise: sender.org || null,
  };
}

/** Lien « mailto: » ouvrant le message dans la messagerie de l'utilisateur (aucun envoi automatique). */
export function mailtoHref(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
