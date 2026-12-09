import type { VerificationStatus } from "@/lib/crm/constants";
import type { ProviderId } from "@/lib/integrations/providers";

export type FindingSource = { provider: ProviderId; label: string; url?: string | null };

/** Un résultat brut renvoyé par un fournisseur (jamais inventé, jamais déduit d'un modèle d'adresse). */
export type Finding = {
  kind: "email" | "phone" | "profile";
  value: string | null; // e-mail, téléphone, ou URL du profil
  firstName?: string | null;
  lastName?: string | null;
  position?: string | null;
  companyName?: string | null;
  domain?: string | null;
  linkedinUrl?: string | null;
  verification: VerificationStatus;
  confidence?: number | null;
  sources: FindingSource[];
};

export class ProviderError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}
