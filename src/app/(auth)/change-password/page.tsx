import type { Metadata } from "next";
import Link from "next/link";
import { requireContext } from "@/lib/auth/context";
import { ChangePasswordForm } from "./change-form";
import { isRecoverySession } from "@/lib/auth/recovery";
import { Alert } from "@/components/ui/alert";

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export const metadata: Metadata = { title: "Mot de passe" };

export default async function ChangePasswordPage() {
  const ctx = await requireContext({ allowPasswordChange: true });
  const recovery = await isRecoverySession();
  const forced = ctx.profile.mustChangePassword;

  return (
    <>
      <h2 className="text-2xl font-semibold tracking-tight text-ink">
        {forced ? "Choisissez votre mot de passe" : recovery ? "Nouveau mot de passe" : "Modifier le mot de passe"}
      </h2>
      <p className="mb-6 mt-2 text-sm text-muted">Compte : {ctx.user.email}</p>
      {forced && (
        <div className="mb-6">
          <Alert tone="info">
            Vous utilisez un mot de passe provisoire. Pour sécuriser votre compte, remplacez-le avant d&apos;accéder au tableau de bord.
          </Alert>
        </div>
      )}
      <ChangePasswordForm askCurrent={!forced && !recovery} />
      {!forced && (
        <Link href="/dashboard" className="mt-6 block text-center text-sm text-muted hover:text-ink">
          Annuler
        </Link>
      )}
    </>
  );
}
