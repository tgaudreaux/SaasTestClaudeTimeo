"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { createCompany, updateCompany } from "@/app/(app)/crm-actions";
import type { ActionResult } from "@/lib/crm/form";
import type { MemberOption } from "@/lib/crm/members";
import { FormFeedback } from "./form-feedback";

export type CompanyValues = {
  id?: string;
  name?: string; domain?: string | null; website?: string | null; industry?: string | null;
  address?: string | null; city?: string | null; postal_code?: string | null; country?: string | null;
  phone?: string | null; employee_count?: string | null; description?: string | null;
  internal_notes?: string | null; owner_id?: string | null; first_contact_at?: string | null;
};

function Field({ label, name, value, type = "text", placeholder, wide }: { label: string; name: keyof CompanyValues; value?: string | null; type?: string; placeholder?: string; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label className="pf-label" htmlFor={`c-${name}`}>{label}</label>
      <input id={`c-${name}`} name={name} type={type} defaultValue={value ?? ""} placeholder={placeholder} className="pf-input" />
    </div>
  );
}

export function CompanyForm({ initial, members }: { initial?: CompanyValues; members: MemberOption[] }) {
  const isEdit = Boolean(initial?.id);
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(isEdit ? updateCompany : createCompany, undefined);
  const v = initial ?? {};
  const homonym = state?.duplicate && state.error?.includes("Créer quand même");

  return (
    <form action={action} className="space-y-6">
      {isEdit && <input type="hidden" name="id" value={v.id} />}
      <FormFeedback state={state} success="Modifications enregistrées." />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="pf-label" htmlFor="c-name">Nom de l&apos;entreprise *</label>
          <input id="c-name" name="name" required defaultValue={v.name ?? ""} className="pf-input" placeholder="Exemple SAS" />
        </div>
        <Field label="Site Internet" name="website" value={v.website} placeholder="https://exemple.fr" />
        <Field label="Nom de domaine" name="domain" value={v.domain} placeholder="exemple.fr (déduit du site si vide)" />
        <Field label="Secteur d'activité" name="industry" value={v.industry} placeholder="Immobilier, Industrie…" />
        <Field label="Effectif" name="employee_count" value={v.employee_count} placeholder="50-200" />
        <Field label="Téléphone (standard)" name="phone" value={v.phone} placeholder="01 23 45 67 89" />
        <div>
          <label className="pf-label" htmlFor="c-owner">Commercial responsable</label>
          <select id="c-owner" name="owner_id" defaultValue={v.owner_id ?? ""} className="pf-input">
            <option value="">— Non attribué —</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <Field label="Adresse" name="address" value={v.address} wide />
        <Field label="Code postal" name="postal_code" value={v.postal_code} />
        <Field label="Ville" name="city" value={v.city} />
        <Field label="Pays" name="country" value={v.country ?? (isEdit ? "" : "France")} />
        <Field label="Date de premier contact" name="first_contact_at" value={v.first_contact_at} type="date" />
        <div className="sm:col-span-2">
          <label className="pf-label" htmlFor="c-description">Description</label>
          <textarea id="c-description" name="description" rows={3} defaultValue={v.description ?? ""} className="pf-input" />
        </div>
        <div className="sm:col-span-2">
          <label className="pf-label" htmlFor="c-notes">Commentaires internes</label>
          <textarea id="c-notes" name="internal_notes" rows={3} defaultValue={v.internal_notes ?? ""} className="pf-input" placeholder="Visible uniquement par votre équipe" />
        </div>
      </div>

      <div className="flex items-center justify-end gap-4">
        {homonym && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirm_duplicate" className="h-4 w-4 accent-[var(--pf-primary)]" /> Créer quand même
          </label>
        )}
        <button type="submit" disabled={pending} className="pf-btn-primary">
          {pending && <Loader2 size={16} className="animate-spin" />}
          {isEdit ? "Enregistrer les modifications" : "Créer l'entreprise"}
        </button>
      </div>
    </form>
  );
}
