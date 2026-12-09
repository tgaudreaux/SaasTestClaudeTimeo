export const TASK_KINDS = ["call", "email", "meeting", "follow_up", "other"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  call: "Appel", email: "E-mail", meeting: "Rendez-vous", follow_up: "Relance", other: "Autre",
};

export const TEMPLATE_CATEGORIES = ["first_contact", "follow_up", "meeting", "proposal", "other"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];
export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  first_contact: "Premier contact", follow_up: "Relance", meeting: "Prise de rendez-vous", proposal: "Proposition", other: "Autre",
};

export const CAMPAIGN_STATUSES = ["draft", "active", "paused", "done"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: "Brouillon", active: "En cours", paused: "En pause", done: "Terminée",
};

export const MEMBER_STATUSES = ["pending", "drafted", "sent", "replied", "excluded"] as const;
export type CampaignMemberStatus = (typeof MEMBER_STATUSES)[number];
export const MEMBER_STATUS_LABELS: Record<CampaignMemberStatus, string> = {
  pending: "À préparer", drafted: "Brouillon prêt", sent: "Envoyé", replied: "A répondu", excluded: "Exclu",
};

/** Fichiers acceptés dans la bibliothèque de pièces jointes. */
export const ATTACHMENT_EXTENSIONS = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "txt", "csv", "png", "jpg", "jpeg", "gif", "webp", "zip"];
export const ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}
