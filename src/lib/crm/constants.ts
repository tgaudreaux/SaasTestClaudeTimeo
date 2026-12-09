export const PROSPECT_STATUSES = [
  "new", "to_qualify", "identified", "details_found", "details_verified",
  "first_email_sent", "awaiting_reply", "follow_up", "interested", "meeting",
  "proposal_sent", "negotiation", "won", "lost", "do_not_contact",
] as const;
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

export const STATUS_LABELS: Record<ProspectStatus, string> = {
  new: "Nouveau prospect",
  to_qualify: "À qualifier",
  identified: "Contact identifié",
  details_found: "Coordonnées trouvées",
  details_verified: "Coordonnées vérifiées",
  first_email_sent: "Premier e-mail envoyé",
  awaiting_reply: "En attente de réponse",
  follow_up: "Relance à effectuer",
  interested: "Contact intéressé",
  meeting: "Rendez-vous obtenu",
  proposal_sent: "Proposition envoyée",
  negotiation: "En négociation",
  won: "Client gagné",
  lost: "Perdu",
  do_not_contact: "Ne plus contacter",
};

/** Teinte discrète par grande étape du cycle de vente. */
export const STATUS_TONE: Record<ProspectStatus, "neutral" | "info" | "progress" | "hot" | "success" | "danger"> = {
  new: "neutral", to_qualify: "neutral", identified: "neutral",
  details_found: "info", details_verified: "info",
  first_email_sent: "progress", awaiting_reply: "progress", follow_up: "progress",
  interested: "hot", meeting: "hot", proposal_sent: "hot", negotiation: "hot",
  won: "success", lost: "danger", do_not_contact: "danger",
};

export const VERIFICATION_STATUSES = ["verified", "provider_valid", "unverified", "uncertain", "invalid", "unavailable"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  verified: "Vérifié",
  provider_valid: "Valide selon le fournisseur",
  unverified: "Non vérifié",
  uncertain: "Incertain",
  invalid: "Invalide",
  unavailable: "Non disponible",
};

export const VERIFICATION_TONE: Record<VerificationStatus, "success" | "info" | "neutral" | "warning" | "danger"> = {
  verified: "success",
  provider_valid: "info",
  unverified: "neutral",
  uncertain: "warning",
  invalid: "danger",
  unavailable: "neutral",
};

export const PHONE_KINDS = ["direct", "mobile", "switchboard", "other"] as const;
export type PhoneKind = (typeof PHONE_KINDS)[number];
export const PHONE_KIND_LABELS: Record<PhoneKind, string> = {
  direct: "Ligne directe",
  mobile: "Mobile professionnel",
  switchboard: "Standard",
  other: "Autre",
};

export const NOTE_KINDS = ["note", "call", "meeting"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number] | "status_change" | "email";
export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  note: "Note",
  call: "Compte rendu d'appel",
  meeting: "Compte rendu de rendez-vous",
  status_change: "Changement de statut",
  email: "E-mail envoyé",
};

/** Sources proposées lors d'une saisie manuelle (la saisie libre reste possible). */
export const MANUAL_SOURCES = [
  "Saisie manuelle",
  "Carte de visite",
  "Site Internet de l'entreprise",
  "Échange direct",
  "Salon / événement",
  "ContactOut (copie manuelle)",
  "Import CSV",
];
