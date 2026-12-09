"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/crm/form";

/** Bouton qui lance une action serveur, affiche l'attente puis l'erreur éventuelle. */
export function RunButton({
  action, children, pendingLabel = "En cours…", className = "pf-btn-secondary", confirmText, title,
}: {
  action: () => Promise<ActionResult | undefined>;
  children: React.ReactNode;
  pendingLabel?: string;
  className?: string;
  confirmText?: string;
  title?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        title={title}
        disabled={pending}
        className={className}
        onClick={() => {
          if (confirmText && !confirm(confirmText)) return;
          setError(null);
          start(async () => {
            const res = await action();
            if (res?.error) setError(res.error);
          });
        }}
      >
        {pending ? <><Loader2 size={15} className="animate-spin" /> {pendingLabel}</> : children}
      </button>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  );
}
