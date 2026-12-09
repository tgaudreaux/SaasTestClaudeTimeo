"use client";

import { useActionState, useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { addNote } from "@/app/(app)/crm-actions";
import { NOTE_KIND_LABELS, NOTE_KINDS } from "@/lib/crm/constants";
import type { ActionResult } from "@/lib/crm/form";
import { Alert } from "@/components/ui/alert";

/** Ajout d'une note ou d'un compte rendu (appel, rendez-vous) à un contact ou une entreprise. */
export function NoteForm({ contactId, companyId }: { contactId?: string; companyId?: string }) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(addNote, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form
      ref={ref}
      action={(fd) => {
        // Décalage horaire du navigateur, pour enregistrer la bonne heure de l'échange.
        fd.set("tz_offset", String(new Date().getTimezoneOffset()));
        action(fd);
      }}
      className="space-y-3"
    >
      {contactId && <input type="hidden" name="contact_id" value={contactId} />}
      {companyId && <input type="hidden" name="company_id" value={companyId} />}
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <select name="kind" defaultValue="note" className="pf-input w-auto py-2" aria-label="Type">
          {NOTE_KINDS.map((k) => <option key={k} value={k}>{NOTE_KIND_LABELS[k]}</option>)}
        </select>
        <input type="datetime-local" name="occurred_at" className="pf-input w-auto py-2" aria-label="Date de l'échange" />
      </div>
      <textarea name="body" required rows={3} maxLength={10000} className="pf-input" placeholder="Résumé de l'échange, points clés, prochaines étapes…" />
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className="pf-btn-primary py-2">
          {pending && <Loader2 size={15} className="animate-spin" />} Ajouter à l&apos;historique
        </button>
      </div>
    </form>
  );
}
