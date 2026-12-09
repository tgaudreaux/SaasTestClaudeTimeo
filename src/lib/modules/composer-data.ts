import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AppContext } from "@/lib/auth/context";
import { contactVars } from "./template";
import type { ComposerContact, ComposerTemplate } from "@/components/modules/email-composer";

/** Données du rédacteur : contacts joignables, modèles, documents partageables. */
export async function composerData(ctx: AppContext) {
  const supabase = await createClient();
  const [{ data: contacts }, { data: templates }, { data: attachments }] = await Promise.all([
    supabase
      .from("contacts")
      .select("id, first_name, last_name, job_title, companies(name, website, city), contact_emails!inner(email, is_primary, verification_status)")
      .eq("org_id", ctx.org.id)
      .neq("status", "do_not_contact")
      .order("last_name")
      .limit(1000),
    supabase.from("email_templates").select("id, name, subject, body").eq("org_id", ctx.org.id).order("name"),
    supabase.from("attachments").select("id, name").eq("org_id", ctx.org.id).order("name").limit(200),
  ]);
  const sender = { name: ctx.profile.fullName, org: ctx.org.name };
  const list: ComposerContact[] = (contacts ?? []).map((c) => {
    const company = c.companies as unknown as { name: string; website: string | null; city: string | null } | null;
    const emails = (c.contact_emails as { email: string; is_primary: boolean; verification_status: string }[])
      .filter((e) => e.verification_status !== "invalid")
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
      .map((e) => e.email);
    return { id: c.id, name: `${c.first_name} ${c.last_name}`.trim(), company: company?.name ?? null, emails, vars: contactVars({ ...c, company }, sender) };
  }).filter((c) => c.emails.length > 0);
  return { contacts: list, templates: (templates ?? []) as ComposerTemplate[], attachments: attachments ?? [] };
}
