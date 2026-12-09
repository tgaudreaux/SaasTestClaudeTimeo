"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { markEmailSent } from "@/app/(app)/module-actions";
import { mailtoHref } from "@/lib/modules/template";

/** Ouvre le message dans la messagerie de l'utilisateur, puis lui fait confirmer l'envoi. */
export function EmailActions({ id, to, subject, body }: { id: string; to: string; subject: string; body: string }) {
  const [opened, setOpened] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={mailtoHref(to, subject, body)} onClick={() => setOpened(true)} className="pf-btn-primary py-2">
        <ExternalLink size={15} /> Ouvrir dans ma messagerie
      </a>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm("Confirmez-vous avoir envoyé ce message depuis votre messagerie ? Il sera inscrit dans l'historique du contact.")) return;
          start(async () => { const r = await markEmailSent(id); if (r.error) setError(r.error); });
        }}
        className={opened ? "pf-btn-primary py-2" : "pf-btn-secondary py-2"}
      >
        {pending ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} J&apos;ai envoyé ce message
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
