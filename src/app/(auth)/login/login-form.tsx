"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { login, type FormState } from "../actions";
import { PasswordInput } from "@/components/ui/password-input";
import { Alert } from "@/components/ui/alert";

export function LoginForm({ next, notice }: { next?: string; notice?: { tone: "info" | "success" | "error"; text: string } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(login, undefined);

  return (
    <form action={action} className="space-y-5" noValidate>
      {state?.error ? <Alert tone="error">{state.error}</Alert> : notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label htmlFor="email" className="pf-label">Adresse e-mail professionnelle</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          defaultValue={state?.email}
          placeholder="prenom.nom@entreprise.fr"
          className="pf-input"
        />
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor="password" className="text-sm font-medium text-ink">Mot de passe</label>
          <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">
            Mot de passe oublié ?
          </Link>
        </div>
        <PasswordInput id="password" name="password" autoComplete="current-password" required placeholder="••••••••••••" />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted">
        <input type="checkbox" name="remember" className="mt-0.5 h-4 w-4 rounded border-line accent-[var(--pf-primary)]" />
        <span>
          <span className="font-medium text-ink">Rester connecté</span> pendant 30 jours
          <span className="block text-xs">À ne pas cocher sur un ordinateur partagé.</span>
        </span>
      </label>
      <button type="submit" disabled={pending} className="pf-btn-primary w-full py-3">
        {pending && <Loader2 size={16} className="animate-spin" />}
        {pending ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
