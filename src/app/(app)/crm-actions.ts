"use server";

/**
 * Actions serveur du CRM.
 * Toutes les écritures passent par le client Supabase de l'utilisateur :
 * les politiques RLS de la base vérifient donc chaque opération.
 */
import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertRole } from "@/lib/auth/context";
import { audit } from "@/lib/audit";
import {
  NOTE_KINDS, PHONE_KINDS, PROSPECT_STATUSES, VERIFICATION_STATUSES,
  type PhoneKind, type ProspectStatus, type VerificationStatus,
} from "@/lib/crm/constants";
import { extractDomain, normalizeEmail, normalizeLinkedin, normalizePhone, normalizeWebsite } from "@/lib/crm/normalize";
import { dateOrNull, dbError, text, uuidOrNull, type ActionResult } from "@/lib/crm/form";

const ALL_ROLES = ["admin", "manager", "sales"] as const;

/** Échappe les caractères spéciaux d'un motif ILIKE (recherche exacte, insensible à la casse). */
const exact = (v: string) => v.replace(/[\\%_]/g, (c) => "\\" + c);

async function ctxOrError() {
  try {
    return { ctx: await assertRole([...ALL_ROLES]) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

function invalidate(...paths: string[]) {
  for (const p of ["/dashboard", "/companies", "/contacts", ...paths]) revalidatePath(p);
  refresh();
}

const isStatus = (v: unknown): v is ProspectStatus => (PROSPECT_STATUSES as readonly string[]).includes(v as string);
const isVerification = (v: unknown): v is VerificationStatus => (VERIFICATION_STATUSES as readonly string[]).includes(v as string);
const isPhoneKind = (v: unknown): v is PhoneKind => (PHONE_KINDS as readonly string[]).includes(v as string);

// =====================================================================
// Entreprises
// =====================================================================

function readCompany(form: FormData): { values?: Record<string, unknown>; error?: string } {
  const name = text(form, "name", 200);
  if (!name) return { error: "Le nom de l'entreprise est obligatoire." };

  const websiteRaw = text(form, "website", 500);
  const website = websiteRaw ? normalizeWebsite(websiteRaw) : null;
  if (websiteRaw && !website) return { error: "L'adresse du site Internet n'est pas valide." };

  const domainRaw = text(form, "domain", 200);
  const domain = domainRaw ? extractDomain(domainRaw) : website ? extractDomain(website) : null;
  if (domainRaw && !domain) return { error: "Le nom de domaine n'est pas valide (exemple : entreprise.fr)." };

  const phoneRaw = text(form, "phone", 40);
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "Le numéro de téléphone n'est pas valide." };

  return {
    values: {
      name,
      domain,
      website,
      industry: text(form, "industry", 120),
      address: text(form, "address", 300),
      city: text(form, "city", 120),
      postal_code: text(form, "postal_code", 20),
      country: text(form, "country", 80),
      phone,
      employee_count: text(form, "employee_count", 40),
      description: text(form, "description", 5000),
      internal_notes: text(form, "internal_notes", 5000),
      owner_id: uuidOrNull(form, "owner_id"),
      first_contact_at: dateOrNull(form, "first_contact_at"),
    },
  };
}

export async function createCompany(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const { values, error: invalid } = readCompany(form);
  if (!values) return { error: invalid };

  const supabase = await createClient();
  // Doublons : même domaine = même entreprise (bloquant) ; même nom = à confirmer.
  if (values.domain) {
    const { data: same } = await supabase.from("companies").select("id, name").eq("org_id", ctx.org.id).eq("domain", values.domain as string).maybeSingle();
    if (same) return { error: `Une entreprise utilise déjà le domaine ${values.domain}.`, duplicate: { label: same.name, href: `/companies/${same.id}` } };
  }
  if (form.get("confirm_duplicate") !== "on") {
    const { data: homonym } = await supabase.from("companies").select("id, name, city").eq("org_id", ctx.org.id).ilike("name", exact(values.name as string)).limit(1).maybeSingle();
    if (homonym) {
      return {
        error: `Une entreprise nommée « ${homonym.name} »${homonym.city ? ` (${homonym.city})` : ""} existe déjà. S'il s'agit bien d'une autre entreprise, cochez « Créer quand même ».`,
        duplicate: { label: homonym.name, href: `/companies/${homonym.id}` },
      };
    }
  }

  const { data, error: dbErr } = await supabase.from("companies").insert({ ...values, org_id: ctx.org.id }).select("id").single();
  if (dbErr || !data) return { error: dbError(dbErr) };
  invalidate();
  redirect(`/companies/${data.id}?created=1`);
}

export async function updateCompany(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const id = uuidOrNull(form, "id");
  if (!id) return { error: "Entreprise introuvable." };
  const { values, error: invalid } = readCompany(form);
  if (!values) return { error: invalid };

  const supabase = await createClient();
  if (values.domain) {
    const { data: same } = await supabase.from("companies").select("id, name").eq("org_id", ctx.org.id).eq("domain", values.domain as string).neq("id", id).maybeSingle();
    if (same) return { error: `Le domaine ${values.domain} est déjà utilisé par une autre fiche.`, duplicate: { label: same.name, href: `/companies/${same.id}` } };
  }
  const { error: dbErr } = await supabase.from("companies").update(values).eq("id", id).eq("org_id", ctx.org.id);
  if (dbErr) return { error: dbError(dbErr) };
  invalidate(`/companies/${id}`);
  return { ok: true };
}

export async function deleteCompany(id: string): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  if (ctx.role === "sales") return { error: "Seuls les administrateurs et responsables peuvent supprimer une entreprise." };
  const supabase = await createClient();
  const { data, error: dbErr } = await supabase.from("companies").delete().eq("id", id).eq("org_id", ctx.org.id).select("name");
  if (dbErr || !data?.length) return { error: dbError(dbErr, "Suppression impossible.") };
  await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "company.deleted", entity: "company", entityId: id, metadata: { name: data[0].name } });
  invalidate();
  redirect("/companies?deleted=1");
}

// =====================================================================
// Contacts
// =====================================================================

function readContact(form: FormData): { values?: Record<string, unknown>; error?: string } {
  const lastName = text(form, "last_name", 100);
  if (!lastName) return { error: "Le nom du contact est obligatoire." };
  const linkedinRaw = text(form, "linkedin_url", 500);
  const linkedin = linkedinRaw ? normalizeLinkedin(linkedinRaw) : null;
  if (linkedinRaw && !linkedin) return { error: "Le profil LinkedIn doit être une adresse linkedin.com." };
  const status = form.get("status");
  return {
    values: {
      first_name: text(form, "first_name", 100) ?? "",
      last_name: lastName,
      job_title: text(form, "job_title", 150),
      department: text(form, "department", 120),
      linkedin_url: linkedin,
      company_id: uuidOrNull(form, "company_id"),
      owner_id: uuidOrNull(form, "owner_id"),
      next_action: text(form, "next_action", 300),
      next_action_at: dateOrNull(form, "next_action_at"),
      ...(isStatus(status) ? { status } : {}),
    },
  };
}

export async function createContact(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const { values, error: invalid } = readContact(form);
  if (!values) return { error: invalid };

  // Coordonnées facultatives saisies à la création
  const emailRaw = text(form, "email", 254);
  const email = emailRaw ? normalizeEmail(emailRaw) : null;
  if (emailRaw && !email) return { error: "L'adresse e-mail n'est pas valide." };
  const phoneRaw = text(form, "phone", 40);
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { error: "Le numéro de téléphone n'est pas valide." };
  const source = text(form, "source", 120) ?? "Saisie manuelle";
  const emailStatus = isVerification(form.get("email_status")) ? form.get("email_status") : "unverified";
  const phoneKind = isPhoneKind(form.get("phone_kind")) ? form.get("phone_kind") : "direct";

  const supabase = await createClient();

  // Nouvelle entreprise saisie à la volée
  const newCompany = text(form, "new_company_name", 200);
  if (!values.company_id && newCompany) {
    const { data: existing } = await supabase.from("companies").select("id").eq("org_id", ctx.org.id).ilike("name", exact(newCompany)).limit(1).maybeSingle();
    if (existing) {
      values.company_id = existing.id;
    } else {
      const { data: created, error: cErr } = await supabase.from("companies").insert({ org_id: ctx.org.id, name: newCompany }).select("id").single();
      if (cErr || !created) return { error: dbError(cErr, "Impossible de créer l'entreprise.") };
      values.company_id = created.id;
    }
  }

  // Doublons : un e-mail appartient à une seule personne ; même nom dans la même entreprise = à confirmer.
  if (email) {
    const { data: owner } = await supabase.from("contact_emails").select("contact_id, contacts(first_name, last_name)").eq("org_id", ctx.org.id).eq("email", email).limit(1).maybeSingle();
    if (owner) {
      const c = owner.contacts as unknown as { first_name: string; last_name: string };
      return { error: `L'adresse ${email} est déjà enregistrée pour ${c.first_name} ${c.last_name}.`, duplicate: { label: `${c.first_name} ${c.last_name}`, href: `/contacts/${owner.contact_id}` } };
    }
  }
  if (form.get("confirm_duplicate") !== "on") {
    let q = supabase.from("contacts").select("id, first_name, last_name, job_title").eq("org_id", ctx.org.id)
      .ilike("last_name", exact(values.last_name as string)).ilike("first_name", values.first_name ? exact(values.first_name as string) : "%");
    q = values.company_id ? q.eq("company_id", values.company_id as string) : q.is("company_id", null);
    const { data: homonym } = await q.limit(1).maybeSingle();
    if (homonym) {
      return {
        error: `${homonym.first_name} ${homonym.last_name}${homonym.job_title ? ` (${homonym.job_title})` : ""} existe déjà dans cette entreprise. S'il s'agit d'une autre personne, cochez « Créer quand même ».`,
        duplicate: { label: `${homonym.first_name} ${homonym.last_name}`, href: `/contacts/${homonym.id}` },
      };
    }
  }

  const { data: contact, error: dbErr } = await supabase.from("contacts").insert({ ...values, org_id: ctx.org.id }).select("id").single();
  if (dbErr || !contact) return { error: dbError(dbErr) };

  if (email) {
    const { error: eErr } = await supabase.from("contact_emails").insert({
      org_id: ctx.org.id, contact_id: contact.id, email, is_primary: true, verification_status: emailStatus, source,
    });
    if (eErr) {
      await supabase.from("contacts").delete().eq("id", contact.id);
      return { error: dbError(eErr, "Impossible d'enregistrer l'adresse e-mail.") };
    }
  }
  if (phone) {
    const { error: pErr } = await supabase.from("contact_phones").insert({
      org_id: ctx.org.id, contact_id: contact.id, phone, kind: phoneKind, is_primary: true, source,
    });
    if (pErr) {
      await supabase.from("contacts").delete().eq("id", contact.id);
      return { error: dbError(pErr, "Impossible d'enregistrer le téléphone.") };
    }
  }
  invalidate(values.company_id ? `/companies/${values.company_id}` : "/contacts");
  redirect(`/contacts/${contact.id}?created=1`);
}

export async function updateContact(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const id = uuidOrNull(form, "id");
  if (!id) return { error: "Contact introuvable." };
  const { values, error: invalid } = readContact(form);
  if (!values) return { error: invalid };
  const supabase = await createClient();
  const { error: dbErr } = await supabase.from("contacts").update(values).eq("id", id).eq("org_id", ctx.org.id);
  if (dbErr) return { error: dbError(dbErr) };
  invalidate(`/contacts/${id}`);
  return { ok: true };
}

export async function updateContactStatus(id: string, status: string): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  if (!isStatus(status)) return { error: "Statut inconnu." };
  const supabase = await createClient();
  const { data, error: dbErr } = await supabase.from("contacts").update({ status }).eq("id", id).eq("org_id", ctx.org.id).select("id");
  if (dbErr || !data?.length) return { error: dbError(dbErr, "Mise à jour impossible.") };
  invalidate(`/contacts/${id}`);
  return { ok: true };
}

export async function deleteContact(id: string): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  if (ctx.role === "sales") return { error: "Seuls les administrateurs et responsables peuvent supprimer un contact." };
  const supabase = await createClient();
  const { data, error: dbErr } = await supabase.from("contacts").delete().eq("id", id).eq("org_id", ctx.org.id).select("first_name, last_name");
  if (dbErr || !data?.length) return { error: dbError(dbErr, "Suppression impossible.") };
  await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "contact.deleted", entity: "contact", entityId: id, metadata: { name: `${data[0].first_name} ${data[0].last_name}` } });
  invalidate();
  redirect("/contacts?deleted=1");
}

// =====================================================================
// Coordonnées (e-mails, téléphones) — on ajoute, on ne remplace jamais.
// =====================================================================

export async function addEmail(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const contactId = uuidOrNull(form, "contact_id");
  const email = normalizeEmail(text(form, "email", 254) ?? "");
  if (!contactId) return { error: "Contact introuvable." };
  if (!email) return { error: "L'adresse e-mail n'est pas valide." };
  const sourceUrlRaw = text(form, "source_url", 1000);
  const sourceUrl = sourceUrlRaw ? normalizeWebsite(sourceUrlRaw) : null;
  if (sourceUrlRaw && !sourceUrl) return { error: "Le lien vers la source n'est pas valide." };

  const supabase = await createClient();
  const { data: owner } = await supabase.from("contact_emails").select("contact_id, contacts(first_name, last_name)").eq("org_id", ctx.org.id).eq("email", email).limit(1).maybeSingle();
  if (owner) {
    const c = owner.contacts as unknown as { first_name: string; last_name: string };
    return owner.contact_id === contactId
      ? { error: "Cette adresse est déjà enregistrée pour ce contact." }
      : { error: `Cette adresse est déjà associée à ${c.first_name} ${c.last_name}.`, duplicate: { label: `${c.first_name} ${c.last_name}`, href: `/contacts/${owner.contact_id}` } };
  }
  const { count } = await supabase.from("contact_emails").select("id", { count: "exact", head: true }).eq("contact_id", contactId);
  const { error: dbErr } = await supabase.from("contact_emails").insert({
    org_id: ctx.org.id,
    contact_id: contactId,
    email,
    is_primary: (count ?? 0) === 0,
    verification_status: isVerification(form.get("verification_status")) ? form.get("verification_status") : "unverified",
    source: text(form, "source", 120) ?? "Saisie manuelle",
    source_url: sourceUrl,
  });
  if (dbErr) return { error: dbError(dbErr) };
  invalidate(`/contacts/${contactId}`);
  return { ok: true };
}

export async function addPhone(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const contactId = uuidOrNull(form, "contact_id");
  const phone = normalizePhone(text(form, "phone", 40) ?? "");
  if (!contactId) return { error: "Contact introuvable." };
  if (!phone) return { error: "Le numéro de téléphone n'est pas valide." };
  const supabase = await createClient();
  const { count } = await supabase.from("contact_phones").select("id", { count: "exact", head: true }).eq("contact_id", contactId);
  const { error: dbErr } = await supabase.from("contact_phones").insert({
    org_id: ctx.org.id,
    contact_id: contactId,
    phone,
    kind: isPhoneKind(form.get("kind")) ? form.get("kind") : "direct",
    is_primary: (count ?? 0) === 0,
    verification_status: isVerification(form.get("verification_status")) ? form.get("verification_status") : "unverified",
    source: text(form, "source", 120) ?? "Saisie manuelle",
  });
  if (dbErr) return { error: dbErr.code === "23505" ? "Ce numéro est déjà enregistré pour ce contact." : dbError(dbErr) };
  invalidate(`/contacts/${contactId}`);
  return { ok: true };
}

type ChannelTable = "contact_emails" | "contact_phones";
const channelTable = (t: string): ChannelTable | null => (t === "email" ? "contact_emails" : t === "phone" ? "contact_phones" : null);

/** Définit la coordonnée principale (une seule par contact). */
export async function setPrimary(kind: string, id: string): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const table = channelTable(kind);
  if (!table) return { error: "Type inconnu." };
  const supabase = await createClient();
  const { data: row } = await supabase.from(table).select("contact_id").eq("id", id).eq("org_id", ctx.org.id).single();
  if (!row) return { error: "Coordonnée introuvable." };
  await supabase.from(table).update({ is_primary: false }).eq("contact_id", row.contact_id).eq("is_primary", true);
  const { error: dbErr } = await supabase.from(table).update({ is_primary: true }).eq("id", id);
  if (dbErr) return { error: dbError(dbErr) };
  invalidate(`/contacts/${row.contact_id}`);
  return { ok: true };
}

export async function setVerification(kind: string, id: string, status: string): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const table = channelTable(kind);
  if (!table || !isVerification(status)) return { error: "Valeur inconnue." };
  const supabase = await createClient();
  const { data, error: dbErr } = await supabase.from(table).update({ verification_status: status }).eq("id", id).eq("org_id", ctx.org.id).select("contact_id");
  if (dbErr || !data?.length) return { error: dbError(dbErr, "Mise à jour impossible.") };
  invalidate(`/contacts/${data[0].contact_id}`);
  return { ok: true };
}

export async function removeChannel(kind: string, id: string): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const table = channelTable(kind);
  if (!table) return { error: "Type inconnu." };
  const supabase = await createClient();
  const { data, error: dbErr } = await supabase.from(table).delete().eq("id", id).eq("org_id", ctx.org.id).select("contact_id");
  if (dbErr) return { error: dbError(dbErr) };
  if (!data?.length) return { error: "Vous ne pouvez retirer que les coordonnées que vous avez ajoutées (ou être responsable/administrateur)." };
  invalidate(`/contacts/${data[0].contact_id}`);
  return { ok: true };
}

// =====================================================================
// Notes et comptes rendus
// =====================================================================

export async function addNote(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await ctxOrError();
  if (!ctx) return { error };
  const body = text(form, "body", 10000);
  if (!body) return { error: "Le contenu de la note est vide." };
  const contactId = uuidOrNull(form, "contact_id");
  const companyId = uuidOrNull(form, "company_id");
  if (!contactId && !companyId) return { error: "Note sans destinataire." };
  const kind = (NOTE_KINDS as readonly string[]).includes(form.get("kind") as string) ? form.get("kind") : "note";
  const occurredRaw = text(form, "occurred_at", 20);
  // La date saisie est l'heure locale du navigateur : on la convertit avec le décalage horaire transmis.
  const tz = Number(form.get("tz_offset"));
  const parsed = occurredRaw ? Date.parse(`${occurredRaw}Z`) : NaN;
  const occurred = Number.isNaN(parsed)
    ? new Date().toISOString()
    : new Date(parsed + (Number.isFinite(tz) ? tz : 0) * 60_000).toISOString();

  const supabase = await createClient();
  const { error: dbErr } = await supabase.from("notes").insert({
    org_id: ctx.org.id, contact_id: contactId, company_id: companyId, kind, body, occurred_at: occurred,
  });
  if (dbErr) return { error: dbError(dbErr) };
  invalidate(contactId ? `/contacts/${contactId}` : `/companies/${companyId}`);
  return { ok: true };
}
