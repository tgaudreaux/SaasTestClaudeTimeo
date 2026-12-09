"use client";

import { useActionState, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { changePassword, type ChangeState } from "./actions";
import { PasswordInput } from "@/components/ui/password-input";
import { Alert } from "@/components/ui/alert";

const rules = [
  { label: "12 caractères minimum", test: (p: string) => p.length >= 12 },
  { label: "Une minuscule", test: (p: string) => /[a-z]/.test(p) },
  { label: "Une majuscule", test: (p: string) => /[A-Z]/.test(p) },
  { label: "Un chiffre", test: (p: string) => /[0-9]/.test(p) },
];

export function ChangePasswordForm({ askCurrent }: { askCurrent: boolean }) {
  const [state, action, pending] = useActionState<ChangeState, FormData>(changePassword, undefined);
  const [pwd, setPwd] = useState("");

  return (
    <form action={action} className="space-y-5" noValidate>
      {state?.error && <Alert tone="error">{state.error}</Alert>}
      {askCurrent && (
        <div>
          <label htmlFor="current" className="pf-label">Mot de passe actuel</label>
          <PasswordInput id="current" name="current" autoComplete="current-password" required />
        </div>
      )}
      <div>
        <label htmlFor="password" className="pf-label">Nouveau mot de passe</label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required onChange={(e) => setPwd(e.target.value)} />
        <ul className="mt-2.5 grid grid-cols-2 gap-1.5">
          {rules.map((r) => {
            const ok = r.test(pwd);
            return (
              <li key={r.label} className={`flex items-center gap-1.5 text-xs ${ok ? "text-success" : "text-muted"}`}>
                <Check size={13} className={ok ? "opacity-100" : "opacity-30"} /> {r.label}
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <label htmlFor="confirm" className="pf-label">Confirmer le nouveau mot de passe</label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required />
      </div>
      <button type="submit" disabled={pending} className="pf-btn-primary w-full py-3">
        {pending && <Loader2 size={16} className="animate-spin" />}
        Enregistrer le nouveau mot de passe
      </button>
    </form>
  );
}
