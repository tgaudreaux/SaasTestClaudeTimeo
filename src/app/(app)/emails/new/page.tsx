import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireContext } from "@/lib/auth/context";
import { composerData } from "@/lib/modules/composer-data";
import { renderTemplate } from "@/lib/modules/template";
import { EmailComposer } from "@/components/modules/email-composer";

export const metadata: Metadata = { title: "Nouvel e-mail" };

// Page liée à la session de l'utilisateur : rendue à chaque requête.
export const instant = false;

export default async function NewEmailPage({ searchParams }: PageProps<"/emails/new">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const data = await composerData(ctx);
  const contactId = typeof sp.contact === "string" ? sp.contact : null;
  const contact = data.contacts.find((c) => c.id === contactId);
  const template = data.templates.find((t) => t.id === sp.template);
  return (
    <div className="space-y-6">
      <Link href="/emails" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> E-mails</Link>
      <h1 className="text-2xl font-semibold tracking-tight">Nouvel e-mail</h1>
      <div className="pf-card p-5">
        <EmailComposer
          {...data}
          initial={{
            contactId: contact?.id ?? null,
            to: contact?.emails[0],
            templateId: template?.id ?? null,
            subject: template ? renderTemplate(template.subject, contact?.vars ?? {}).text : "",
            body: template ? renderTemplate(template.body, contact?.vars ?? {}).text : "",
          }}
        />
      </div>
    </div>
  );
}
