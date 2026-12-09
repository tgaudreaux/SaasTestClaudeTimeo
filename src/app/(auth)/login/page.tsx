import type { Metadata } from "next";
import { LoginForm } from "./login-form";

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export const metadata: Metadata = { title: "Connexion" };

const notices = {
  logged_out: { tone: "success", text: "Vous êtes déconnecté. À bientôt !" },
  password_reset: { tone: "success", text: "Mot de passe modifié. Vous pouvez vous connecter." },
  no_access: { tone: "error", text: "Votre compte n'a accès à aucune entreprise active. Contactez votre administrateur." },
  link_invalid: { tone: "error", text: "Ce lien est invalide ou a expiré. Faites une nouvelle demande de réinitialisation." },
} as const;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const key =
    sp.logged_out ? "logged_out" : (sp.error as keyof typeof notices | undefined) ?? (sp.info as keyof typeof notices | undefined);
  const notice = key && key in notices ? notices[key as keyof typeof notices] : undefined;

  return (
    <>
      <h2 className="text-2xl font-semibold tracking-tight text-ink">Connexion à votre espace</h2>
      <p className="mb-8 mt-2 text-sm text-muted">Identifiez-vous pour accéder à votre tableau de bord.</p>
      <LoginForm next={typeof sp.next === "string" ? sp.next : undefined} notice={notice} />
      <p className="mt-8 text-center text-xs text-muted">
        Pas encore de compte ? Les accès sont créés par l&apos;administrateur de votre entreprise.
      </p>
    </>
  );
}
