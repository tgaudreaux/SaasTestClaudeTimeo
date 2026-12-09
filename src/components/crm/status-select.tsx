"use client";

import { useState, useTransition } from "react";
import { updateContactStatus } from "@/app/(app)/crm-actions";
import { PROSPECT_STATUSES, STATUS_LABELS, type ProspectStatus } from "@/lib/crm/constants";

/** Changement rapide du statut commercial depuis la fiche contact. */
export function StatusSelect({ contactId, status }: { contactId: string; status: ProspectStatus }) {
  const [value, setValue] = useState(status);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <select
        aria-label="Statut commercial"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as ProspectStatus;
          const previous = value;
          setValue(next);
          start(async () => {
            const res = await updateContactStatus(contactId, next);
            if (res.error) { setValue(previous); setError(res.error); }
          });
        }}
        className="pf-input w-60 py-2 font-medium"
      >
        {PROSPECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
      </select>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
