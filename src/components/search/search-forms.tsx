"use client";

import { useActionState } from "react";
import { Loader2, Search } from "lucide-react";
import { runCompanySearch, runPersonSearch, verifyAddress } from "@/app/(app)/search-actions";
import type { ActionResult } from "@/lib/crm/form";
import { Alert } from "@/components/ui/alert";

function Submit({ pending, label }: { pending: boolean; label: string }) {
  return (
    <button disabled={pending} className="pf-btn-primary">
      {pending ? <><Loader2 size={16} className="animate-spin" /> Recherche auprès des fournisseurs…</> : <><Search size={16} /> {label}</>}
    </button>
  );
}

export function CompanySearchForm({ defaults }: { defaults?: { domain?: string; company?: string } }) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(runCompanySearch, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="s-domain" className="pf-label">Nom de domaine</label>
          <input id="s-domain" name="domain" defaultValue={defaults?.domain} placeholder="entreprise.fr" className="pf-input" />
        </div>
        <div>
          <label htmlFor="s-company" className="pf-label">ou nom de l&apos;entreprise</label>
          <input id="s-company" name="company" defaultValue={defaults?.company} placeholder="Nom de l'entreprise" className="pf-input" />
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <label htmlFor="s-limit" className="pf-label">Nombre maximal de résultats Hunter.io</label>
          <select id="s-limit" name="limit" defaultValue="10" className="pf-input w-40">
            <option value="10">10</option><option value="25">25</option><option value="50">50</option><option value="100">100</option>
          </select>
          <p className="mt-1 text-xs text-muted">Selon votre offre Hunter.io, une recherche peut consommer un ou plusieurs crédits.</p>
        </div>
        <Submit pending={pending} label="Rechercher les contacts" />
      </div>
    </form>
  );
}

export function PersonSearchForm() {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(runPersonSearch, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="p-fn" className="pf-label">Prénom</label><input id="p-fn" name="first_name" className="pf-input" /></div>
        <div><label htmlFor="p-ln" className="pf-label">Nom *</label><input id="p-ln" name="last_name" required className="pf-input" /></div>
        <div><label htmlFor="p-co" className="pf-label">Entreprise</label><input id="p-co" name="company" className="pf-input" /></div>
        <div><label htmlFor="p-do" className="pf-label">Domaine de l&apos;entreprise</label><input id="p-do" name="domain" placeholder="entreprise.fr" className="pf-input" /></div>
        <div className="sm:col-span-2">
          <label htmlFor="p-li" className="pf-label">Profil LinkedIn (facultatif — utilisé par ContactOut)</label>
          <input id="p-li" name="linkedin_url" placeholder="https://www.linkedin.com/in/…" className="pf-input" />
        </div>
      </div>
      <div className="flex justify-end"><Submit pending={pending} label="Rechercher cette personne" /></div>
    </form>
  );
}

export function VerifyForm() {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(verifyAddress, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <div>
        <label htmlFor="v-email" className="pf-label">Adresse e-mail à vérifier</label>
        <input id="v-email" name="email" type="email" required placeholder="prenom.nom@entreprise.fr" className="pf-input" />
        <p className="mt-1 text-xs text-muted">Vérification de délivrabilité par Hunter.io. Si l&apos;adresse est déjà dans le CRM, son statut est mis à jour.</p>
      </div>
      <div className="flex justify-end"><Submit pending={pending} label="Vérifier" /></div>
    </form>
  );
}
