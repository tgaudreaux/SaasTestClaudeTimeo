"use client";

import { useActionState, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { saveTemplate } from "@/app/(app)/module-actions";
import type { ActionResult } from "@/lib/crm/form";
import { TEMPLATE_CATEGORIES, TEMPLATE_CATEGORY_LABELS } from "@/lib/modules/constants";
import { renderTemplate, TEMPLATE_VARIABLES, type TemplateVars } from "@/lib/modules/template";
import { Alert } from "@/components/ui/alert";

// Exemple fictif, uniquement pour l'aperçu (jamais enregistré ni envoyé).
const SAMPLE: TemplateVars = {
  prenom: "Camille", nom: "Durand", nom_complet: "Camille Durand", poste: "Directrice des achats",
  entreprise: "Exemple SAS", site_entreprise: "https://www.exemple.fr", ville: "Lyon",
};

export function TemplateForm({ initial, sender }: {
  initial?: { id: string; name: string; category: string; subject: string; body: string };
  sender: { name: string; org: string };
}) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(saveTemplate, undefined);
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [target, setTarget] = useState<"subject" | "body">("body");
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const vars = { ...SAMPLE, mon_nom: sender.name, mon_entreprise: sender.org };

  const insert = (key: string) => {
    const token = `{{${key}}}`;
    const el = target === "subject" ? subjectRef.current : bodyRef.current;
    const value = target === "subject" ? subject : body;
    const pos = el?.selectionStart ?? value.length;
    const next = value.slice(0, pos) + token + value.slice(el?.selectionEnd ?? pos);
    if (target === "subject") setSubject(next); else setBody(next);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos + token.length, pos + token.length); });
  };

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        {initial && <input type="hidden" name="id" value={initial.id} />}
        {state?.error && <Alert tone="error">{state.error}</Alert>}
        {state?.ok && <Alert tone="success">Modèle enregistré.</Alert>}
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <div><label htmlFor="t-name" className="pf-label">Nom du modèle *</label><input id="t-name" name="name" required maxLength={150} defaultValue={initial?.name} className="pf-input" /></div>
          <div>
            <label htmlFor="t-cat" className="pf-label">Catégorie</label>
            <select id="t-cat" name="category" defaultValue={initial?.category ?? "first_contact"} className="pf-input">
              {TEMPLATE_CATEGORIES.map((c) => <option key={c} value={c}>{TEMPLATE_CATEGORY_LABELS[c]}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="t-subject" className="pf-label">Objet *</label>
          <input id="t-subject" ref={subjectRef} name="subject" required maxLength={300} value={subject} onFocus={() => setTarget("subject")} onChange={(e) => setSubject(e.target.value)} className="pf-input" />
        </div>
        <div>
          <label htmlFor="t-body" className="pf-label">Message *</label>
          <textarea id="t-body" ref={bodyRef} name="body" required rows={12} maxLength={20000} value={body} onFocus={() => setTarget("body")} onChange={(e) => setBody(e.target.value)} className="pf-input font-[inherit]" />
        </div>
        <div>
          <p className="pf-label">Insérer une variable {target === "subject" ? "dans l'objet" : "dans le message"}</p>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_VARIABLES.map((v) => (
              <button key={v.key} type="button" onClick={() => insert(v.key)} title={v.label} className="rounded-md border border-line px-2 py-1 font-mono text-xs text-muted hover:border-primary hover:text-primary">
                {`{{${v.key}}}`}
              </button>
            ))}
          </div>
        </div>
        <button disabled={pending} className="pf-btn-primary">{pending && <Loader2 size={15} className="animate-spin" />} Enregistrer le modèle</button>
      </div>
      <div>
        <p className="pf-label">Aperçu (avec un contact d&apos;exemple)</p>
        <div className="pf-card space-y-3 bg-surface-2/40 p-4 text-sm">
          <p><span className="text-muted">Objet : </span><strong>{renderTemplate(subject, vars).text || "—"}</strong></p>
          <div className="whitespace-pre-wrap border-t border-line pt-3">{renderTemplate(body, vars).text || <span className="text-muted">Le message apparaîtra ici.</span>}</div>
        </div>
        <p className="mt-2 text-xs text-muted">Lors de la préparation d&apos;un e-mail, les variables sont remplacées par les informations du contact. Une information absente est signalée, jamais inventée.</p>
      </div>
    </form>
  );
}
