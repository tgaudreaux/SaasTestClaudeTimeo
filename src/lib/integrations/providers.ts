/** Description des fournisseurs de données (aucune donnée secrète ici). */
export const PROVIDER_IDS = ["hunter", "contactout", "brave"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const PROVIDERS: Record<ProviderId, {
  name: string;
  sourceLabel: string;
  description: string;
  uses: string[];
  keyUrl: string;
  keyHelp: string;
}> = {
  hunter: {
    name: "Hunter.io",
    sourceLabel: "Hunter.io",
    description: "Adresses e-mail professionnelles publiées sur le Web, avec leurs sources, et vérification de délivrabilité.",
    uses: ["Recherche par entreprise (domaine)", "Recherche d'une personne", "Vérification d'une adresse"],
    keyUrl: "https://hunter.io/api-keys",
    keyHelp: "Connectez-vous à Hunter.io → menu « API » → copiez votre clé (API key).",
  },
  contactout: {
    name: "ContactOut",
    sourceLabel: "ContactOut",
    description: "Coordonnées professionnelles à partir d'un profil LinkedIn ou d'un nom et d'une entreprise (API ContactOut, offre API requise — différente de l'extension Chrome).",
    uses: ["Recherche d'une personne", "Enrichissement par profil LinkedIn"],
    keyUrl: "https://contactout.com/api",
    keyHelp: "La clé API est fournie par ContactOut avec une offre API (à demander depuis votre compte ou auprès de leur équipe).",
  },
  brave: {
    name: "Brave Search API",
    sourceLabel: "Recherche web",
    description: "API officielle de recherche web : profils LinkedIn publics et adresses publiées sur des pages publiques, toujours avec le lien de la page source.",
    uses: ["Profils publics d'une entreprise", "Adresses publiées sur le Web", "Recherche d'une personne"],
    keyUrl: "https://api-dashboard.search.brave.com/",
    keyHelp: "Créez un compte sur le tableau de bord Brave Search API → abonnement (une offre gratuite existe) → « API Keys ».",
  },
};
