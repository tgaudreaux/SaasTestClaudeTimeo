"use client";

import { useRef, useState, useTransition } from "react";
import { Download, Loader2, Trash2, Upload } from "lucide-react";
import { attachmentLink, deleteAttachment, finalizeUpload, prepareUpload } from "@/app/(app)/module-actions";
import { ATTACHMENT_EXTENSIONS, ATTACHMENT_MAX_BYTES } from "@/lib/modules/constants";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { Alert } from "@/components/ui/alert";

/** Envoi en 3 étapes : autorisation du serveur → envoi direct au stockage privé → enregistrement. */
export function UploadForm() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLInputElement>(null);

  const upload = () => {
    const files = [...(fileRef.current?.files ?? [])];
    if (!files.length) return setMessage({ tone: "error", text: "Choisissez un ou plusieurs fichiers." });
    setMessage(null);
    start(async () => {
      let ok = 0;
      for (const file of files) {
        if (file.size > ATTACHMENT_MAX_BYTES) { setMessage({ tone: "error", text: `${file.name} : 25 Mo maximum.` }); continue; }
        const prep = await prepareUpload({ name: file.name, size: file.size, type: file.type });
        if (!prep.path || !prep.token) { setMessage({ tone: "error", text: `${file.name} : ${prep.error}` }); continue; }
        const { error } = await createBrowserSupabase().storage.from("attachments").uploadToSignedUrl(prep.path, prep.token, file, { contentType: file.type || undefined });
        if (error) { setMessage({ tone: "error", text: `${file.name} : l'envoi a échoué.` }); continue; }
        const fin = await finalizeUpload({ path: prep.path, name: file.name, size: file.size, type: file.type, description: descRef.current?.value });
        if (fin.error) { setMessage({ tone: "error", text: `${file.name} : ${fin.error}` }); continue; }
        ok++;
      }
      if (ok) {
        setMessage({ tone: "success", text: `${ok} fichier${ok > 1 ? "s" : ""} ajouté${ok > 1 ? "s" : ""} à la bibliothèque.` });
        if (fileRef.current) fileRef.current.value = "";
        if (descRef.current) descRef.current.value = "";
      }
    });
  };

  return (
    <div className="space-y-3">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input ref={fileRef} type="file" multiple accept={ATTACHMENT_EXTENSIONS.map((e) => `.${e}`).join(",")} className="pf-input py-2" aria-label="Fichiers" />
        <input ref={descRef} maxLength={500} placeholder="Description (facultatif)" className="pf-input" aria-label="Description" />
        <button type="button" onClick={upload} disabled={pending} className="pf-btn-primary">
          {pending ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} Envoyer
        </button>
      </div>
      <p className="text-xs text-muted">Formats : {ATTACHMENT_EXTENSIONS.join(", ")} — 25 Mo maximum par fichier. Les fichiers sont privés : seuls les membres de votre entreprise y accèdent.</p>
    </div>
  );
}

export function AttachmentActions({ id, name, canDelete }: { id: string; name: string; canDelete: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-1">
      {error && <span className="text-xs text-danger">{error}</span>}
      <button
        type="button"
        disabled={pending}
        aria-label={`Télécharger ${name}`}
        onClick={() => start(async () => { const r = await attachmentLink(id); if (r.url) window.location.href = r.url; else setError(r.error ?? "Erreur"); })}
        className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
      >
        {pending ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
      </button>
      {canDelete && (
        <button
          type="button"
          disabled={pending}
          aria-label={`Supprimer ${name}`}
          onClick={() => { if (confirm(`Supprimer « ${name} » ?`)) start(async () => { const r = await deleteAttachment(id); if (r.error) setError(r.error); }); }}
          className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={15} />
        </button>
      )}
    </span>
  );
}
