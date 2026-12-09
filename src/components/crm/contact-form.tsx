"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { createContact, updateContact } from "@/app/(app)/crm-actions";
import { MANUAL_SOURCES, PHONE_KIND_LABELS, PHONE_KINDS, PROSPECT_STATUSES, STATUS_LABELS, VERIFICATION_LABELS, VERIFICATION_STATUSES } from "@/lib/crm/constants";
import type { ActionResult } from "@/lib/crm/form";
import type { MemberOption } from "@/lib/crm/members";
import { FormFeedback } from "./form-feedback";

export type ContactValues = {
  id?: string;
  first_name?: string; last_name?: string; job_title?: string | null; department?: string | null;
  linkedin_url?: string | null; company_id?: string | null; owner_id?: string | null; status?: string;
  next_action?: string | null; next_action_at?: string | null;
};

export function ContactForm({ initial, members, companies }: { initial?: ContactValues; members: MemberOption[]; companies: { id: string; name: string }[] }) {
  const isEdit = Boolean(initial?.id);
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(isEdit ? updateContact : createContact, undefined);
  const v = initial ?? {};
  const [companyMode, setCompanyMode] = useState<"existing" | "new">(companies.length || isEdit ? "existing" : "new");
  const homonym = state?.duplicate && state.error?.includes("Créer quand même");

  return (
    <form action={action} className="space-y-6">
      {isEdit && <input type="hidden" name="id" value={v.id} />}
      <FormFeedback state={state} success="Modifications enregistrées." />

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">Identité</legend>
        <div>
          <label className="pf-label" htmlFor="p-first">Prénom</label>
          <input id="p-first" name="first_name" defaultValue={v.first_name ?? ""} className="pf-input" placeholder="Jean" />
        </div>
        <div>
          <label className="pf-label" htmlFor="p-last">Nom *</label>
          <input id="p-last" name="last_name" required defaultValue={v.last_name ?? ""} className="pf-input" placeholder="Dupont" />
        </div>
        <div>
          <label className="pf-label" htmlFor="p-job">Fonction</label>
          <input id="p-job" name="job_title" defaultValue={v.job_title ?? ""} className="pf-input" placeholder="Directeur commercial" />
        </div>
        <div>
          <label className="pf-label" htmlFor="p-dept">Service</label>
          <input id="p-dept" name="department" defaultValue={v.department ?? ""} className="pf-input" placeholder="Ventes" />
        </div>
        <div className="sm:col-span-2">
          <label className="pf-label" htmlFor="p-li">Profil LinkedIn</label>
          <input id="p-li" name="linkedin_url" defaultValue={v.linkedin_url ?? ""} className="pf-input" placeholder="https://www.linkedin.com/in/…" />
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-semibold">Entreprise</legend>
        {!isEdit && companies.length > 0 && (
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={companyMode === "existing"} onChange={() => setCompanyMode("existing")} className="accent-[var(--pf-primary)]" /> Entreprise existante</label>
            <label className="flex items-center gap-2"><input type="radio" checked={companyMode === "new"} onChange={() => setCompanyMode("new")} className="accent-[var(--pf-primary)]" /> Nouvelle entreprise</label>
          </div>
        )}
        {companyMode === "existing" ? (
          <select name="company_id" defaultValue={v.company_id ?? ""} className="pf-input" aria-label="Entreprise">
            <option value="">— Aucune entreprise —</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        ) : (
          <input name="new_company_name" className="pf-input" placeholder="Nom de l'entreprise (créée automatiquement)" aria-label="Nouvelle entreprise" />
        )}
      </fieldset>

      {!isEdit && (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-semibold">Coordonnées professionnelles</legend>
          <p className="text-xs text-muted sm:col-span-2">Facultatif. D&apos;autres adresses et numéros pourront être ajoutés sur la fiche. N&apos;enregistrez que des coordonnées professionnelles réellement obtenues.</p>
          <div>
            <label className="pf-label" htmlFor="p-email">Adresse e-mail</label>
            <input id="p-email" name="email" type="email" className="pf-input" placeholder="jean.dupont@exemple.fr" />
          </div>
          <div>
            <label className="pf-label" htmlFor="p-email-status">Statut de l&apos;adresse</label>
            <select id="p-email-status" name="email_status" defaultValue="unverified" className="pf-input">
              {VERIFICATION_STATUSES.map((s) => <option key={s} value={s}>{VERIFICATION_LABELS[s]}</option>)}
            </select>
          </div>
          <div>
            <label className="pf-label" htmlFor="p-phone">Téléphone professionnel</label>
            <input id="p-phone" name="phone" className="pf-input" placeholder="06 12 34 56 78" />
          </div>
          <div>
            <label className="pf-label" htmlFor="p-phone-kind">Type de numéro</label>
            <select id="p-phone-kind" name="phone_kind" defaultValue="direct" className="pf-input">
              {PHONE_KINDS.map((k) => <option key={k} value={k}>{PHONE_KIND_LABELS[k]}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="pf-label" htmlFor="p-source">Provenance de ces coordonnées</label>
            <input id="p-source" name="source" list="sources" defaultValue="Saisie manuelle" className="pf-input" />
            <datalist id="sources">{MANUAL_SOURCES.map((s) => <option key={s} value={s} />)}</datalist>
          </div>
        </fieldset>
      )}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">Suivi commercial</legend>
        <div>
          <label className="pf-label" htmlFor="p-status">Statut</label>
          <select id="p-status" name="status" defaultValue={v.status ?? "new"} className="pf-input">
            {PROSPECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div>
          <label className="pf-label" htmlFor="p-owner">Commercial responsable</label>
          <select id="p-owner" name="owner_id" defaultValue={v.owner_id ?? ""} className="pf-input">
            <option value="">— Non attribué —</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className="pf-label" htmlFor="p-next">Prochaine action</label>
          <input id="p-next" name="next_action" defaultValue={v.next_action ?? ""} className="pf-input" placeholder="Rappeler pour fixer un rendez-vous" />
        </div>
        <div>
          <label className="pf-label" htmlFor="p-next-at">Date prévue</label>
          <input id="p-next-at" name="next_action_at" type="date" defaultValue={v.next_action_at ?? ""} className="pf-input" />
        </div>
      </fieldset>

      <div className="flex items-center justify-end gap-4">
        {homonym && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirm_duplicate" className="h-4 w-4 accent-[var(--pf-primary)]" /> Créer quand même
          </label>
        )}
        <button type="submit" disabled={pending} className="pf-btn-primary">
          {pending && <Loader2 size={16} className="animate-spin" />}
          {isEdit ? "Enregistrer les modifications" : "Créer le contact"}
        </button>
      </div>
    </form>
  );
}
