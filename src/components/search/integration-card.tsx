"use client";

import { useActionState } from "react";
import { CheckCircle2, CircleAlert, CircleDashed, ExternalLink, KeyRound, Loader2 } from "lucide-react";
import { removeIntegration, saveIntegration, testIntegration } from "@/app/(app)/search-actions";
import type { ActionResult } from "@/lib/crm/form";
import type { ProviderId } from "@/lib/integrations/providers";
import { PasswordInput } from "@/components/ui/password-input";
import { Alert } from "@/components/ui/alert";
import { RunButton } from "./run-button";

export type IntegrationView = {
  provider: ProviderId;
  name: string;
  description: string;
  uses: string[];
  keyUrl: string;
  keyHelp: string;
  configured: boolean;
  keyHint: string | null;
  status: "untested" | "ok" | "error";
  message: string | null;
  checkedAt: string | null;
  usage: string | null;
};

export function IntegrationCard({ item, canEdit }: { item: IntegrationView; canEdit: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(saveIntegration, undefined);
  const StatusIcon = !item.configured ? CircleDashed : item.status === "ok" ? CheckCircle2 : CircleAlert;
  const tone = !item.configured ? "text-muted" : item.status === "ok" ? "text-success" : "text-danger";

  return (
    <section className="pf-card p-5" aria-label={item.name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h2 className="font-semibold">{item.name}</h2>
          <p className="mt-1 text-sm text-muted">{item.description}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {item.uses.map((u) => <li key={u} className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">{u}</li>)}
          </ul>
        </div>
        <p className={`flex items-center gap-1.5 text-sm font-medium ${tone}`}>
          <StatusIcon size={16} />
          {!item.configured ? "Non configuré" : item.status === "ok" ? "Connecté" : "Erreur"}
        </p>
      </div>

      {item.configured && (
        <div className="mt-4 rounded-lg bg-surface-2 p-3 text-xs text-muted">
          <p>Clé enregistrée : <span className="font-mono">{item.keyHint}</span>{item.checkedAt && ` · dernier test le ${item.checkedAt}`}</p>
          {item.message && <p className={item.status === "error" ? "mt-1 text-danger" : "mt-1"}>{item.message}</p>}
          {item.usage && <p className="mt-1">{item.usage}</p>}
        </div>
      )}

      {canEdit ? (
        <form action={action} className="mt-4 space-y-3">
          <input type="hidden" name="provider" value={item.provider} />
          {state?.error && <Alert tone="error">{state.error}</Alert>}
          {state?.ok && <Alert tone="success">Clé testée avec succès et enregistrée (chiffrée).</Alert>}
          <div>
            <label htmlFor={`key-${item.provider}`} className="pf-label">{item.configured ? "Remplacer la clé API" : "Clé API"}</label>
            <PasswordInput id={`key-${item.provider}`} name="key" autoComplete="off" placeholder="Collez votre clé API ici" />
            <p className="mt-1 text-xs text-muted">
              {item.keyHelp}{" "}
              <a href={item.keyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">
                Obtenir une clé <ExternalLink size={11} />
              </a>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button disabled={pending} className="pf-btn-primary py-2">
              {pending ? <><Loader2 size={15} className="animate-spin" /> Test de la clé…</> : <><KeyRound size={15} /> Tester et enregistrer</>}
            </button>
            {item.configured && (
              <>
                <RunButton action={() => testIntegration(item.provider)} pendingLabel="Test…" className="pf-btn-secondary py-2">Tester la connexion</RunButton>
                <RunButton
                  action={() => removeIntegration(item.provider)}
                  confirmText={`Retirer la clé ${item.name} ? Les recherches avec ce fournisseur ne seront plus possibles.`}
                  className="pf-btn-ghost py-2 text-danger hover:bg-danger-soft hover:text-danger"
                >
                  Retirer la clé
                </RunButton>
              </>
            )}
          </div>
        </form>
      ) : (
        !item.configured && <p className="mt-4 text-xs text-muted">Seul un administrateur peut ajouter une clé.</p>
      )}
    </section>
  );
}
