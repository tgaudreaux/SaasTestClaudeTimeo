"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { forgotPassword, type FormState } from "../actions";
import { Alert } from "@/components/ui/alert";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPassword, undefined);

  return (
    <>
      <Link href="/login" className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} /> Retour à la connexion
      </Link>
      <h2 className="text-2xl font-semibold tracking-tight text-ink">Mot de passe oublié</h2>
      <p className="mb-8 mt-2 text-sm text-muted">
        Indiquez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe.
      </p>
      <form action={action} className="space-y-5" noValidate>
        {state?.error && <Alert tone="error">{state.error}</Alert>}
        {state?.success && <Alert tone="success">{state.success}</Alert>}
        <div>
          <label htmlFor="email" className="pf-label">Adresse e-mail</label>
          <input id="email" name="email" type="email" required autoFocus autoComplete="email" className="pf-input" placeholder="prenom.nom@entreprise.fr" />
        </div>
        <button type="submit" disabled={pending} className="pf-btn-primary w-full py-3">
          {pending && <Loader2 size={16} className="animate-spin" />}
          Envoyer le lien de réinitialisation
        </button>
      </form>
    </>
  );
}
