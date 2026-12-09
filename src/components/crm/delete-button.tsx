"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { ActionResult } from "@/lib/crm/form";

/** Bouton de suppression avec confirmation (réservé aux administrateurs et responsables). */
export function DeleteButton({ label, confirmText, onDelete }: { label: string; confirmText: string; onDelete: () => Promise<ActionResult> }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      {error && <span className="text-xs text-danger">{error}</span>}
      <button
        type="button"
        disabled={pending}
        className="pf-btn-ghost px-3 py-2 text-danger hover:bg-danger-soft hover:text-danger"
        onClick={() => {
          if (!confirm(confirmText)) return;
          start(async () => {
            const res = await onDelete();
            if (res?.error) setError(res.error);
          });
        }}
      >
        <Trash2 size={15} /> {label}
      </button>
    </div>
  );
}
