import type { ActionResult } from "@/lib/crm/form";

/** Plafonds par lancement automatique, pour préserver les crédits des fournisseurs. */
export const MAX_BATCH_COMPANIES = 5;
export const MAX_BATCH_CONTACTS = 10;

export type BatchResult = ActionResult & { summary?: string; details?: { label: string; href?: string; note: string }[] };
