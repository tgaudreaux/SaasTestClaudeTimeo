"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import type { BatchResult } from "@/lib/search/limits";
import { Alert } from "@/components/ui/alert";

/**
 * Formulaire englobant un tableau à cases à cocher (rendu côté serveur)
 * pour lancer une action automatique sur la sélection.
 */
export function BatchForm({
  action, field, max, label, help, disabledReason, children,
}: {
  action: (prev: BatchResult | undefined, form: FormData) => Promise<BatchResult>;
  field: string;
  max: number;
  label: string;
  help: string;
  disabledReason?: string | null;
  children: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLFormElement>(null);
  const recount = () => setCount(ref.current?.querySelectorAll(`input[name="${field}"]:checked`).length ?? 0);

  return (
    <form ref={ref} action={formAction} onChange={recount} className="space-y-3">
      <div className="pf-card flex flex-wrap items-center gap-3 p-3 text-sm">
        <Sparkles size={16} className="text-primary" />
        <span className="flex-1 text-muted">{disabledReason ?? help}</span>
        {!disabledReason && (
          <button disabled={pending || count === 0 || count > max} className="pf-btn-primary py-2">
            {pending ? <><Loader2 size={15} className="animate-spin" /> Recherche en cours…</> : `${label} (${count}/${max})`}
          </button>
        )}
      </div>
      {count > max && <Alert tone="error">{max} éléments au maximum par lancement.</Alert>}
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {state?.summary && (
        <Alert tone="success">
          <p className="font-medium">{state.summary}</p>
          <ul className="mt-1 space-y-0.5">
            {state.details?.map((d, i) => (
              <li key={i}>
                {d.href ? <Link href={d.href} className="underline">{d.label}</Link> : d.label} — {d.note}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {children}
    </form>
  );
}
