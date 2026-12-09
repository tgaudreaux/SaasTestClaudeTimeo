import Link from "next/link";
import { Lock } from "lucide-react";

/** Affiché à la place d'une page lorsque le rôle de l'utilisateur ne suffit pas. */
export function AccessDenied({ message = "Cette page est réservée aux administrateurs de l'entreprise." }: { message?: string }) {
  return (
    <div className="pf-card mx-auto mt-10 max-w-md p-8 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-muted">
        <Lock size={22} />
      </span>
      <h1 className="mt-4 text-lg font-semibold">Accès refusé</h1>
      <p className="mt-2 text-sm text-muted">{message}</p>
      <Link href="/dashboard" className="pf-btn-secondary mt-6">Retour au tableau de bord</Link>
    </div>
  );
}
