"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { AlertTriangle, Link2, Loader2, Save } from "lucide-react";
import { attachmentLink, saveEmail } from "@/app/(app)/module-actions";
import type { ActionResult } from "@/lib/crm/form";
import { renderTemplate, type TemplateVars } from "@/lib/modules/template";
import { Alert } from "@/components/ui/alert";

export type ComposerContact = { id: string; name: string; company: string | null; emails: string[]; vars: TemplateVars };
export type ComposerTemplate = { id: string; name: string; subject: string; body: string };

export function EmailComposer({ contacts, templates, attachments, initial }: {
  contacts: ComposerContact[];
  templates: ComposerTemplate[];
  attachments: { id: string; name: string }[];
  initial: { id?: string; contactId?: string | null; to?: string; subject?: string; body?: string; templateId?: string | null };
}) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(saveEmail, undefined);
  const [contactId, setContactId] = useState(initial.contactId ?? "");
  const [to, setTo] = useState(initial.to ?? contacts.find((c) => c.id === initial.contactId)?.emails[0] ?? "");
  const [templateId, setTemplateId] = useState(initial.templateId ?? "");
  const [subject, setSubject] = useState(initial.subject ?? "");
  const [body, setBody] = useState(initial.body ?? "");
  const [linking, startLink] = useTransition();
  const [linkError, setLinkError] = useState<string | null>(null);
  const contact = contacts.find((c) => c.id === contactId);

  const apply = (tplId: string, c: ComposerContact | undefined) => {
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setSubject(renderTemplate(tpl.subject, c?.vars ?? {}).text);
    setBody(renderTemplate(tpl.body, c?.vars ?? {}).text);
  };

  // Variables restées non remplacées (information absente de la fiche).
  const missing = useMemo(() => [...new Set([...`${subject} ${body}`.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => m[1]))], [subject, body]);

  return (
    <form action={action} className="space-y-4">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="contact_id" value={contactId} />
      <input type="hidden" name="template_id" value={templateId} />
      {state?.error && <Alert tone="error">{state.error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="e-contact" className="pf-label">Contact</label>
          <select
            id="e-contact"
            value={contactId}
            onChange={(e) => {
              const c = contacts.find((x) => x.id === e.target.value);
              setContactId(e.target.value);
              setTo(c?.emails[0] ?? "");
              if (templateId) apply(templateId, c);
            }}
            className="pf-input"
          >
            <option value="">— Choisir un contact —</option>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company ? ` · ${c.company}` : ""}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="e-to" className="pf-label">Destinataire *</label>
          {contact && contact.emails.length > 1 ? (
            <select id="e-to" name="to_email" value={to} onChange={(e) => setTo(e.target.value)} className="pf-input">
              {contact.emails.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          ) : (
            <input id="e-to" name="to_email" type="email" required value={to} onChange={(e) => setTo(e.target.value)} className="pf-input" />
          )}
        </div>
      </div>

      <div>
        <label htmlFor="e-template" className="pf-label">Modèle</label>
        <select id="e-template" value={templateId} onChange={(e) => { setTemplateId(e.target.value); apply(e.target.value, contact); }} className="pf-input">
          <option value="">— Sans modèle —</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor="e-subject" className="pf-label">Objet *</label>
        <input id="e-subject" name="subject" required maxLength={300} value={subject} onChange={(e) => setSubject(e.target.value)} className="pf-input" />
      </div>
      <div>
        <label htmlFor="e-body" className="pf-label">Message *</label>
        <textarea id="e-body" name="body" required rows={14} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} className="pf-input" />
      </div>

      {missing.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-warning/20 bg-warning-soft px-3.5 py-3 text-sm text-warning">
          <AlertTriangle size={17} className="mt-px shrink-0" />
          <p>Informations manquantes sur la fiche : {missing.map((m) => `{{${m}}}`).join(", ")}. Complétez la fiche ou modifiez le texte avant l&apos;envoi.</p>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Partager un document par lien (valable 7 jours) :</span>
          <select
            aria-label="Document à partager"
            value=""
            disabled={linking}
            onChange={(e) => {
              const id = e.target.value;
              startLink(async () => {
                setLinkError(null);
                const r = await attachmentLink(id, 7);
                if (r.url) setBody((b) => `${b.trimEnd()}\n\n${r.name} : ${r.url}\n`);
                else setLinkError(r.error ?? "Lien indisponible.");
              });
            }}
            className="pf-input w-auto py-1.5"
          >
            <option value="">Choisir…</option>
            {attachments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {linking && <Loader2 size={15} className="animate-spin text-muted" />}
          {linkError && <span className="text-xs text-danger">{linkError}</span>}
          <Link2 size={14} className="text-muted" />
        </div>
      )}

      <div className="flex justify-end">
        <button disabled={pending} className="pf-btn-primary">{pending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Enregistrer le brouillon</button>
      </div>
    </form>
  );
}
