import Link from "next/link";
import type { ActionResult } from "@/lib/crm/form";
import { Alert } from "@/components/ui/alert";

/** Message d'erreur d'un formulaire, avec lien vers le doublon éventuel. */
export function FormFeedback({ state, success }: { state?: ActionResult; success?: string }) {
  if (state?.error) {
    return (
      <Alert tone="error">
        {state.error}
        {state.duplicate && (
          <>
            {" "}
            <Link href={state.duplicate.href} className="font-medium underline">Ouvrir la fiche « {state.duplicate.label} »</Link>
          </>
        )}
      </Alert>
    );
  }
  if (state?.ok && success) return <Alert tone="success">{success}</Alert>;
  return null;
}
