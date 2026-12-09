"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Check, Copy, ExternalLink, Loader2, Plus, Star, Trash2 } from "lucide-react";
import { addEmail, addPhone, removeChannel, setPrimary, setVerification } from "@/app/(app)/crm-actions";
import { MANUAL_SOURCES, PHONE_KIND_LABELS, PHONE_KINDS, VERIFICATION_LABELS, VERIFICATION_STATUSES, type PhoneKind, type VerificationStatus } from "@/lib/crm/constants";
import type { ActionResult } from "@/lib/crm/form";
import { formatPhone } from "@/lib/crm/normalize";
import { VerificationBadge } from "./badges";
import { FormFeedback } from "./form-feedback";
import { Alert } from "@/components/ui/alert";
import { verifyContactEmail } from "@/app/(app)/search-actions";

export type Channel = {
  id: string;
  value: string;
  isPrimary: boolean;
  status: VerificationStatus;
  source: string;
  sourceUrl: string | null;
  collectedAt: string;
  kind?: PhoneKind;
};

const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      title="Copier"
      aria-label={`Copier ${value}`}
      className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
      onClick={async () => { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}
    >
      {done ? <Check size={14} className="text-success" /> : <Copy size={14} />}
    </button>
  );
}

/** Liste des e-mails ou téléphones d'un contact, avec provenance et statut de vérification. */
export function ChannelList({ type, contactId, items, canVerify = false }: { type: "email" | "phone"; contactId: string; items: Channel[]; canVerify?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
    });

  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      {items.length === 0 && !adding && (
        <p className="text-sm text-muted">{type === "email" ? "Aucune adresse e-mail enregistrée." : "Aucun numéro enregistré."}</p>
      )}
      <ul className={`divide-y divide-line ${pending ? "opacity-60" : ""}`}>
        {items.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
            <button
              type="button"
              disabled={c.isPrimary || pending}
              onClick={() => run(() => setPrimary(type, c.id))}
              title={c.isPrimary ? "Coordonnée principale" : "Définir comme principale"}
              aria-label={c.isPrimary ? "Coordonnée principale" : `Définir ${c.value} comme principale`}
              className={c.isPrimary ? "text-warning" : "text-muted/40 hover:text-warning"}
            >
              <Star size={16} fill={c.isPrimary ? "currentColor" : "none"} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {type === "phone" ? formatPhone(c.value) : c.value}
                {c.kind && <span className="ml-2 text-xs font-normal text-muted">{PHONE_KIND_LABELS[c.kind]}</span>}
              </p>
              <p className="text-xs text-muted">
                Source : {c.source} · {dateFmt.format(new Date(c.collectedAt))}
                {c.sourceUrl && (
                  <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center gap-0.5 text-primary hover:underline">
                    voir la source <ExternalLink size={11} />
                  </a>
                )}
              </p>
            </div>
            <VerificationBadge status={c.status} />
            <select
              aria-label={`Statut de vérification de ${c.value}`}
              value={c.status}
              disabled={pending}
              onChange={(e) => run(() => setVerification(type, c.id, e.target.value))}
              className="rounded-md border border-line bg-surface px-1.5 py-1 text-xs"
            >
              {VERIFICATION_STATUSES.map((s) => <option key={s} value={s}>{VERIFICATION_LABELS[s]}</option>)}
            </select>
            {canVerify && type === "email" && (
              <button
                type="button"
                disabled={pending}
                title="Vérifier la délivrabilité avec Hunter.io"
                onClick={() => run(() => verifyContactEmail(c.id))}
                className="rounded-md border border-line px-1.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
              >
                Vérifier
              </button>
            )}
            <CopyButton value={c.value} />
            <button
              type="button"
              title="Retirer"
              aria-label={`Retirer ${c.value}`}
              disabled={pending}
              onClick={() => { if (confirm(`Retirer ${c.value} de ce contact ?`)) run(() => removeChannel(type, c.id)); }}
              className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
      {adding ? (
        <AddChannelForm type={type} contactId={contactId} onDone={() => setAdding(false)} />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="pf-btn-ghost px-2 py-1.5 text-sm text-primary">
          <Plus size={15} /> {type === "email" ? "Ajouter une adresse e-mail" : "Ajouter un numéro"}
        </button>
      )}
    </div>
  );
}

function AddChannelForm({ type, contactId, onDone }: { type: "email" | "phone"; contactId: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(type === "email" ? addEmail : addPhone, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  return (
    <form ref={ref} action={action} className="space-y-3 rounded-lg border border-line bg-surface-2/50 p-3">
      <input type="hidden" name="contact_id" value={contactId} />
      <FormFeedback state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        {type === "email" ? (
          <input name="email" type="email" required autoFocus placeholder="adresse@entreprise.fr" className="pf-input" aria-label="Adresse e-mail" />
        ) : (
          <div className="flex gap-2">
            <input name="phone" required autoFocus placeholder="06 12 34 56 78" className="pf-input" aria-label="Numéro" />
            <select name="kind" defaultValue="direct" className="pf-input w-40" aria-label="Type">
              {PHONE_KINDS.map((k) => <option key={k} value={k}>{PHONE_KIND_LABELS[k]}</option>)}
            </select>
          </div>
        )}
        <select name="verification_status" defaultValue="unverified" className="pf-input" aria-label="Statut de vérification">
          {VERIFICATION_STATUSES.map((s) => <option key={s} value={s}>{VERIFICATION_LABELS[s]}</option>)}
        </select>
        <input name="source" list={`src-${type}`} defaultValue="Saisie manuelle" className="pf-input" aria-label="Provenance" />
        <datalist id={`src-${type}`}>{MANUAL_SOURCES.map((s) => <option key={s} value={s} />)}</datalist>
        {type === "email" && <input name="source_url" placeholder="Lien vers la source (facultatif)" className="pf-input" aria-label="Lien vers la source" />}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="pf-btn-ghost py-2">Annuler</button>
        <button type="submit" disabled={pending} className="pf-btn-primary py-2">
          {pending && <Loader2 size={15} className="animate-spin" />} Ajouter
        </button>
      </div>
    </form>
  );
}
