"use client";

import { useActionState, useEffect, useRef } from "react";
import { Loader2, Plus } from "lucide-react";
import { createTask } from "@/app/(app)/module-actions";
import type { ActionResult } from "@/lib/crm/form";
import { TASK_KIND_LABELS, TASK_KINDS } from "@/lib/modules/constants";
import { Alert } from "@/components/ui/alert";

export function TaskForm({ members, me, contactId, companyId, linkedLabel }: {
  members: { id: string; name: string }[]; me: string; contactId?: string | null; companyId?: string | null; linkedLabel?: string | null;
}) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(createTask, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form
      ref={ref}
      action={(fd) => {
        fd.set("tz_offset", String(new Date().getTimezoneOffset()));
        action(fd);
      }}
      className="space-y-3"
    >
      {contactId && <input type="hidden" name="contact_id" value={contactId} />}
      {companyId && <input type="hidden" name="company_id" value={companyId} />}
      {linkedLabel && <p className="text-xs text-muted">Tâche liée à : <strong className="text-ink">{linkedLabel}</strong></p>}
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {state?.ok && <Alert tone="success">Tâche ajoutée à l&apos;agenda.</Alert>}
      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        <input name="title" required maxLength={300} placeholder="Ex. : Rappeler pour fixer un rendez-vous" className="pf-input" aria-label="Intitulé" />
        <select name="kind" defaultValue="call" className="pf-input" aria-label="Type">
          {TASK_KINDS.map((k) => <option key={k} value={k}>{TASK_KIND_LABELS[k]}</option>)}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <input type="date" name="due_date" className="pf-input" aria-label="Date" />
        <input type="time" name="due_time" className="pf-input" aria-label="Heure" />
        <select name="assignee_id" defaultValue={me} className="pf-input" aria-label="Assignée à">
          {members.map((m) => <option key={m.id} value={m.id}>{m.id === me ? `Moi (${m.name})` : m.name}</option>)}
        </select>
      </div>
      <textarea name="details" rows={2} maxLength={5000} placeholder="Détails (facultatif)" className="pf-input" aria-label="Détails" />
      <div className="flex justify-end">
        <button disabled={pending} className="pf-btn-primary py-2">{pending ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Ajouter la tâche</button>
      </div>
    </form>
  );
}
