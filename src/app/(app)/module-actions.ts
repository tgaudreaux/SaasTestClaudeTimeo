"use server";

/**
 * Actions serveur : modèles d'e-mails, pièces jointes, agenda, e-mails, campagnes.
 * Les écritures passent par le client Supabase de l'utilisateur (RLS) ;
 * le stockage des fichiers par le serveur après vérification des droits.
 */
import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertRole } from "@/lib/auth/context";
import { dbError, text, uuidOrNull, type ActionResult } from "@/lib/crm/form";
import { normalizeEmail } from "@/lib/crm/normalize";
import { PROSPECT_STATUSES, type ProspectStatus } from "@/lib/crm/constants";
import {
  ATTACHMENT_EXTENSIONS, ATTACHMENT_MAX_BYTES, CAMPAIGN_STATUSES, MEMBER_STATUSES, TASK_KINDS, TEMPLATE_CATEGORIES,
} from "@/lib/modules/constants";
import { contactVars, renderTemplate } from "@/lib/modules/template";

const ALL_ROLES = ["admin", "manager", "sales"] as const;
const BUCKET = "attachments";

async function member() {
  try {
    return { ctx: await assertRole([...ALL_ROLES]) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

const oneOf = <T extends readonly string[]>(list: T, v: unknown, fallback: T[number]): T[number] =>
  (list as readonly string[]).includes(v as string) ? (v as T[number]) : fallback;

function touch(...paths: string[]) {
  for (const p of paths) revalidatePath(p);
  refresh();
}

/** Date + heure saisies dans le fuseau du navigateur → ISO UTC. */
function localDateTime(form: FormData, dateKey: string, timeKey: string): string | null {
  const d = text(form, dateKey, 10);
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = text(form, timeKey, 5);
  const time = t && /^\d{2}:\d{2}$/.test(t) ? t : "09:00";
  const parsed = Date.parse(`${d}T${time}:00Z`);
  if (Number.isNaN(parsed)) return null;
  const tz = Number(form.get("tz_offset"));
  return new Date(parsed + (Number.isFinite(tz) ? tz : 0) * 60_000).toISOString();
}

// =====================================================================
// Modèles d'e-mails
// =====================================================================

function readTemplate(form: FormData) {
  const name = text(form, "name", 150);
  const subject = text(form, "subject", 300);
  const body = text(form, "body", 20000);
  if (!name || !subject || !body) return { error: "Le nom, l'objet et le texte du modèle sont obligatoires." };
  return { values: { name, subject, body, category: oneOf(TEMPLATE_CATEGORIES, form.get("category"), "other") } };
}

export async function saveTemplate(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const { values, error: invalid } = readTemplate(form);
  if (!values) return { error: invalid };
  const id = uuidOrNull(form, "id");
  const supabase = await createClient();
  if (id) {
    const { data, error: e } = await supabase.from("email_templates").update(values).eq("id", id).eq("org_id", ctx.org.id).select("id");
    if (e || !data?.length) return { error: e ? dbError(e) : "Seul l'auteur ou un responsable peut modifier ce modèle." };
    touch("/templates");
    return { ok: true };
  }
  const { data, error: e } = await supabase.from("email_templates").insert({ ...values, org_id: ctx.org.id }).select("id").single();
  if (e || !data) return { error: dbError(e) };
  touch("/templates");
  redirect(`/templates/${data.id}?created=1`);
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("email_templates").delete().eq("id", id).eq("org_id", ctx.org.id).select("id");
  if (e || !data?.length) return { error: e ? dbError(e) : "Seul l'auteur ou un responsable peut supprimer ce modèle." };
  touch("/templates");
  redirect("/templates?deleted=1");
}

// =====================================================================
// Pièces jointes (Supabase Storage, compartiment privé)
// =====================================================================

const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
const safeName = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-120);

/** Étape 1 : vérifie le fichier et renvoie une URL d'envoi signée, à usage unique. */
export async function prepareUpload(file: { name: string; size: number; type: string }): Promise<ActionResult & { path?: string; token?: string }> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  if (!file.name || file.size <= 0) return { error: "Fichier vide." };
  if (file.size > ATTACHMENT_MAX_BYTES) return { error: "Fichier trop volumineux (25 Mo maximum)." };
  if (!ATTACHMENT_EXTENSIONS.includes(extOf(file.name))) return { error: `Type de fichier non accepté. Formats possibles : ${ATTACHMENT_EXTENSIONS.join(", ")}.` };
  const path = `${ctx.org.id}/${randomUUID()}-${safeName(file.name)}`;
  const { data, error: e } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(path);
  if (e || !data) return { error: "Le stockage de fichiers n'est pas disponible. Vérifiez que la migration a été exécutée." };
  return { ok: true, path: data.path, token: data.token };
}

/** Étape 2 : une fois le fichier envoyé, l'enregistre dans la bibliothèque. */
export async function finalizeUpload(file: { path: string; name: string; size: number; type: string; description?: string }): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  if (!file.path.startsWith(`${ctx.org.id}/`)) return { error: "Chemin de fichier invalide." };
  const admin = createAdminClient();
  const folder = file.path.split("/").slice(0, -1).join("/");
  const { data: listed } = await admin.storage.from(BUCKET).list(folder, { search: file.path.split("/").pop() });
  if (!listed?.length) return { error: "Le fichier n'a pas été reçu. Réessayez." };
  const supabase = await createClient();
  const { error: e } = await supabase.from("attachments").insert({
    org_id: ctx.org.id, name: file.name.slice(0, 255), description: file.description?.slice(0, 500) || null,
    storage_path: file.path, mime_type: (file.type || "application/octet-stream").slice(0, 150), size_bytes: file.size,
  });
  if (e) {
    await admin.storage.from(BUCKET).remove([file.path]);
    return { error: dbError(e) };
  }
  touch("/attachments");
  return { ok: true };
}

/** Lien de téléchargement temporaire (accès vérifié par RLS sur la fiche). */
export async function attachmentLink(id: string, days = 1): Promise<ActionResult & { url?: string; name?: string }> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data: row } = await supabase.from("attachments").select("name, storage_path").eq("id", id).eq("org_id", ctx.org.id).maybeSingle();
  if (!row) return { error: "Fichier introuvable." };
  const seconds = Math.min(Math.max(days, 1), 7) * 86_400;
  const { data, error: e } = await createAdminClient().storage.from(BUCKET).createSignedUrl(row.storage_path, seconds, { download: row.name });
  if (e || !data) return { error: "Lien indisponible." };
  return { ok: true, url: data.signedUrl, name: row.name };
}

export async function deleteAttachment(id: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("attachments").delete().eq("id", id).eq("org_id", ctx.org.id).select("storage_path");
  if (e || !data?.length) return { error: e ? dbError(e) : "Seul l'auteur ou un responsable peut supprimer ce fichier." };
  await createAdminClient().storage.from(BUCKET).remove([data[0].storage_path]);
  touch("/attachments");
  return { ok: true };
}

// =====================================================================
// Agenda : tâches
// =====================================================================

export async function createTask(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const title = text(form, "title", 300);
  if (!title) return { error: "Indiquez l'intitulé de la tâche." };
  const contactId = uuidOrNull(form, "contact_id");
  const companyId = uuidOrNull(form, "company_id");
  const supabase = await createClient();
  const { error: e } = await supabase.from("tasks").insert({
    org_id: ctx.org.id, title, details: text(form, "details", 5000),
    kind: oneOf(TASK_KINDS, form.get("kind"), "other"),
    due_at: localDateTime(form, "due_date", "due_time"),
    assignee_id: uuidOrNull(form, "assignee_id") ?? ctx.user.id,
    contact_id: contactId, company_id: companyId,
  });
  if (e) return { error: dbError(e) };
  touch("/agenda", "/dashboard", ...(contactId ? [`/contacts/${contactId}`] : []), ...(companyId ? [`/companies/${companyId}`] : []));
  return { ok: true };
}

export async function toggleTask(id: string, done: boolean): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("tasks").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id).eq("org_id", ctx.org.id).select("contact_id");
  if (e || !data?.length) return { error: e ? dbError(e) : "Seuls l'auteur, la personne assignée ou un responsable peuvent modifier cette tâche." };
  touch("/agenda", "/dashboard", ...(data[0].contact_id ? [`/contacts/${data[0].contact_id}`] : []));
  return { ok: true };
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("tasks").delete().eq("id", id).eq("org_id", ctx.org.id).select("id");
  if (e || !data?.length) return { error: e ? dbError(e) : "Seul l'auteur ou un responsable peut supprimer cette tâche." };
  touch("/agenda", "/dashboard");
  return { ok: true };
}

// =====================================================================
// E-mails (préparés ici, envoyés depuis la messagerie de l'utilisateur)
// =====================================================================

export async function saveEmail(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const to = normalizeEmail(text(form, "to_email", 254) ?? "");
  const subject = text(form, "subject", 300);
  const body = text(form, "body", 20000);
  if (!to) return { error: "L'adresse du destinataire n'est pas valide." };
  if (!subject || !body) return { error: "L'objet et le message sont obligatoires." };
  const contactId = uuidOrNull(form, "contact_id");
  const supabase = await createClient();
  if (contactId) {
    const { data: c } = await supabase.from("contacts").select("status").eq("id", contactId).eq("org_id", ctx.org.id).maybeSingle();
    if (!c) return { error: "Contact introuvable." };
    if (c.status === "do_not_contact") return { error: "Ce contact a demandé à ne plus être contacté." };
  }
  const values = { to_email: to, subject, body, contact_id: contactId, template_id: uuidOrNull(form, "template_id") };
  const id = uuidOrNull(form, "id");
  if (id) {
    const { data, error: e } = await supabase.from("email_messages").update(values).eq("id", id).eq("org_id", ctx.org.id).eq("status", "draft").select("id");
    if (e || !data?.length) return { error: e ? dbError(e) : "Ce message n'est plus modifiable." };
    touch("/emails", `/emails/${id}`);
    redirect(`/emails/${id}?saved=1`);
  }
  const { data, error: e } = await supabase.from("email_messages").insert({ ...values, org_id: ctx.org.id }).select("id").single();
  if (e || !data) return { error: dbError(e) };
  touch("/emails");
  redirect(`/emails/${data.id}?saved=1`);
}

const BEFORE_FIRST_EMAIL: ProspectStatus[] = ["new", "to_qualify", "identified", "details_found", "details_verified"];

/** L'utilisateur confirme avoir envoyé le message depuis sa messagerie. */
export async function markEmailSent(id: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data: msg } = await supabase.from("email_messages").select("id, subject, contact_id, campaign_id, status").eq("id", id).eq("org_id", ctx.org.id).maybeSingle();
  if (!msg) return { error: "Message introuvable." };
  if (msg.status === "sent") return { ok: true };
  const { error: e } = await supabase.from("email_messages").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", id);
  if (e) return { error: dbError(e) };
  if (msg.contact_id) {
    await supabase.from("notes").insert({ org_id: ctx.org.id, contact_id: msg.contact_id, kind: "email", body: `E-mail envoyé : ${msg.subject}` });
    const { data: c } = await supabase.from("contacts").select("status").eq("id", msg.contact_id).maybeSingle();
    if (c && BEFORE_FIRST_EMAIL.includes(c.status as ProspectStatus)) {
      await supabase.from("contacts").update({ status: "first_email_sent" }).eq("id", msg.contact_id);
    }
  }
  if (msg.campaign_id && msg.contact_id) {
    await supabase.from("campaign_members").update({ status: "sent" }).eq("campaign_id", msg.campaign_id).eq("contact_id", msg.contact_id);
  }
  touch("/emails", `/emails/${id}`, "/dashboard", "/contacts", ...(msg.contact_id ? [`/contacts/${msg.contact_id}`] : []), ...(msg.campaign_id ? [`/campaigns/${msg.campaign_id}`] : []));
  return { ok: true };
}

export async function deleteEmail(id: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("email_messages").delete().eq("id", id).eq("org_id", ctx.org.id).eq("status", "draft").select("campaign_id, contact_id");
  if (e || !data?.length) return { error: e ? dbError(e) : "Seuls les brouillons de l'auteur (ou d'un responsable) peuvent être supprimés." };
  if (data[0].campaign_id && data[0].contact_id) {
    await supabase.from("campaign_members").update({ status: "pending" }).eq("campaign_id", data[0].campaign_id).eq("contact_id", data[0].contact_id);
  }
  touch("/emails");
  redirect("/emails?deleted=1");
}

// =====================================================================
// Campagnes
// =====================================================================

export async function saveCampaign(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const name = text(form, "name", 150);
  if (!name) return { error: "Le nom de la campagne est obligatoire." };
  const values = {
    name, description: text(form, "description", 2000), template_id: uuidOrNull(form, "template_id"),
    status: oneOf(CAMPAIGN_STATUSES, form.get("status"), "draft"),
  };
  const id = uuidOrNull(form, "id");
  const supabase = await createClient();
  if (id) {
    const { data, error: e } = await supabase.from("campaigns").update(values).eq("id", id).eq("org_id", ctx.org.id).select("id");
    if (e || !data?.length) return { error: e ? dbError(e) : "Seul l'auteur ou un responsable peut modifier cette campagne." };
    touch("/campaigns", `/campaigns/${id}`);
    return { ok: true };
  }
  const { data, error: e } = await supabase.from("campaigns").insert({ ...values, org_id: ctx.org.id }).select("id").single();
  if (e || !data) return { error: dbError(e) };
  touch("/campaigns");
  redirect(`/campaigns/${data.id}`);
}

export async function deleteCampaign(id: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("campaigns").delete().eq("id", id).eq("org_id", ctx.org.id).select("id");
  if (e || !data?.length) return { error: e ? dbError(e) : "Seul l'auteur ou un responsable peut supprimer cette campagne." };
  touch("/campaigns");
  redirect("/campaigns?deleted=1");
}

/** Ajoute les contacts correspondant aux filtres (jamais ceux qui ne veulent plus être contactés). */
export async function addCampaignMembers(campaignId: string, _prev: ActionResult & { summary?: string } | undefined, form: FormData): Promise<ActionResult & { summary?: string }> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  let q = supabase.from("contacts").select("id, contact_emails(id)").eq("org_id", ctx.org.id).neq("status", "do_not_contact").limit(500);
  const status = form.get("status");
  if ((PROSPECT_STATUSES as readonly string[]).includes(status as string)) q = q.eq("status", status as string);
  const owner = form.get("owner");
  if (owner === "me") q = q.eq("owner_id", ctx.user.id);
  else if (typeof owner === "string" && /^[0-9a-f-]{36}$/.test(owner)) q = q.eq("owner_id", owner);
  const company = uuidOrNull(form, "company_id");
  if (company) q = q.eq("company_id", company);
  const { data: contacts } = await q;
  const withEmail = form.get("with_email") === "on";
  const ids = (contacts ?? [])
    .filter((c) => !withEmail || (c.contact_emails as unknown[]).length > 0)
    .map((c) => c.id as string);
  if (!ids.length) return { error: "Aucun contact ne correspond à ces critères." };
  const { data: inserted, error: e } = await supabase
    .from("campaign_members")
    .upsert(ids.map((contact_id) => ({ org_id: ctx.org.id, campaign_id: campaignId, contact_id })), { onConflict: "campaign_id,contact_id", ignoreDuplicates: true })
    .select("id");
  if (e) return { error: dbError(e) };
  touch(`/campaigns/${campaignId}`);
  const n = inserted?.length ?? 0;
  return { ok: true, summary: `${n} contact${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""}${ids.length > n ? ` (${ids.length - n} déjà présent${ids.length - n > 1 ? "s" : ""})` : ""}.` };
}

export async function setMemberStatus(id: string, status: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  if (!(MEMBER_STATUSES as readonly string[]).includes(status)) return { error: "Statut inconnu." };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("campaign_members").update({ status }).eq("id", id).eq("org_id", ctx.org.id).select("campaign_id");
  if (e || !data?.length) return { error: dbError(e, "Mise à jour impossible.") };
  touch(`/campaigns/${data[0].campaign_id}`, "/dashboard");
  return { ok: true };
}

export async function removeMember(id: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data, error: e } = await supabase.from("campaign_members").delete().eq("id", id).eq("org_id", ctx.org.id).select("campaign_id");
  if (e || !data?.length) return { error: dbError(e, "Suppression impossible.") };
  touch(`/campaigns/${data[0].campaign_id}`);
  return { ok: true };
}

/**
 * Prépare un brouillon personnalisé pour chaque destinataire « À préparer »
 * ayant une adresse e-mail. Aucun message n'est envoyé.
 */
export async function generateDrafts(campaignId: string): Promise<ActionResult & { summary?: string }> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data: campaign } = await supabase.from("campaigns").select("id, template_id, email_templates(subject, body)").eq("id", campaignId).eq("org_id", ctx.org.id).maybeSingle();
  if (!campaign) return { error: "Campagne introuvable." };
  const template = campaign.email_templates as unknown as { subject: string; body: string } | null;
  if (!template) return { error: "Choisissez d'abord un modèle d'e-mail pour cette campagne." };
  const { data: members } = await supabase
    .from("campaign_members")
    .select("id, contact_id, contacts(first_name, last_name, job_title, status, companies(name, website, city), contact_emails(email, is_primary, verification_status))")
    .eq("campaign_id", campaignId)
    .eq("status", "pending")
    .limit(200);
  const sender = { name: ctx.profile.fullName, org: ctx.org.name };
  let created = 0, skipped = 0;
  for (const m of members ?? []) {
    const c = m.contacts as unknown as {
      first_name: string; last_name: string; job_title: string | null; status: string;
      companies: { name: string; website: string | null; city: string | null } | null;
      contact_emails: { email: string; is_primary: boolean; verification_status: string }[];
    } | null;
    const emails = (c?.contact_emails ?? []).filter((e) => e.verification_status !== "invalid");
    const to = (emails.find((e) => e.is_primary) ?? emails[0])?.email;
    if (!c || !to || c.status === "do_not_contact") { skipped++; continue; }
    const vars = contactVars({ ...c, company: c.companies }, sender);
    const { error: e } = await supabase.from("email_messages").insert({
      org_id: ctx.org.id, contact_id: m.contact_id, campaign_id: campaignId, template_id: campaign.template_id,
      to_email: to, subject: renderTemplate(template.subject, vars).text.slice(0, 300), body: renderTemplate(template.body, vars).text,
    });
    if (e) { skipped++; continue; }
    await supabase.from("campaign_members").update({ status: "drafted" }).eq("id", m.id);
    created++;
  }
  touch(`/campaigns/${campaignId}`, "/emails");
  return { ok: true, summary: `${created} brouillon${created > 1 ? "s" : ""} préparé${created > 1 ? "s" : ""}${skipped ? `, ${skipped} contact${skipped > 1 ? "s" : ""} sans adresse utilisable` : ""}. Retrouvez-les dans E-mails.` };
}
