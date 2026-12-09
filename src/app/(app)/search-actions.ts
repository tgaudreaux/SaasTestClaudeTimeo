"use server";

/**
 * Actions serveur : intégrations (clés API) et recherche automatisée de contacts.
 * Les clés ne quittent jamais le serveur ; chaque résultat garde sa source.
 */
import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertRole } from "@/lib/auth/context";
import { audit } from "@/lib/audit";
import { encryptSecret, keyHint } from "@/lib/integrations/crypto";
import { getProviderKeys, recordCheck } from "@/lib/integrations/store";
import { PROVIDER_IDS, PROVIDERS, type ProviderId } from "@/lib/integrations/providers";
import { extractDomain, normalizeEmail, normalizeLinkedin } from "@/lib/crm/normalize";
import { text, type ActionResult } from "@/lib/crm/form";
import { MAX_BATCH_COMPANIES, MAX_BATCH_CONTACTS, type BatchResult } from "@/lib/search/limits";
import { companyCalls, personCalls, runCalls, saveRun, sourceLabel, type CompanyQuery, type PersonQuery } from "@/lib/search/engine";
import { hunterVerify, testProvider } from "@/lib/search/providers";
import type { Finding, FindingSource } from "@/lib/search/types";
import type { VerificationStatus } from "@/lib/crm/constants";

const ALL_ROLES = ["admin", "manager", "sales"] as const;
const isProvider = (v: unknown): v is ProviderId => (PROVIDER_IDS as readonly string[]).includes(v as string);
const exact = (v: string) => v.replace(/[\\%_]/g, (c) => "\\" + c);

async function member() {
  try {
    return { ctx: await assertRole([...ALL_ROLES]) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

const NO_PROVIDER = "Aucun fournisseur n'est configuré pour ce type de recherche. Un administrateur peut ajouter une clé dans Paramètres → Intégrations.";

// =====================================================================
// Intégrations (administrateurs)
// =====================================================================

export async function saveIntegration(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertRole(["admin"]);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const provider = form.get("provider");
  const key = text(form, "key", 500)?.replace(/\s+/g, "");
  if (!isProvider(provider)) return { error: "Fournisseur inconnu." };
  if (!key || key.length < 8) return { error: "La clé API semble incomplète." };

  // On teste la clé AVANT de l'enregistrer : une clé refusée n'est pas conservée.
  const check = await testProvider(provider, key);
  if (!check.ok) return { error: `${PROVIDERS[provider].name} : ${check.message}` };

  const { error } = await createAdminClient().from("integrations").upsert({
    org_id: ctx.org.id, provider, secret: encryptSecret(key), key_hint: keyHint(key),
    status: "ok", status_message: check.message, meta: check.meta ?? {},
    last_checked_at: new Date().toISOString(), configured_by: ctx.user.id, updated_at: new Date().toISOString(),
  });
  if (error) return { error: "Enregistrement impossible. Réessayez." };
  await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "integration.updated", entity: "integration", metadata: { provider } });
  revalidatePath("/settings/integrations");
  refresh();
  return { ok: true };
}

export async function testIntegration(provider: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertRole(["admin"]);
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (!isProvider(provider)) return { error: "Fournisseur inconnu." };
  const key = (await getProviderKeys(ctx.org.id))[provider];
  if (!key) return { error: "Clé absente ou illisible : saisissez-la de nouveau." };
  const check = await testProvider(provider, key);
  await recordCheck(ctx.org.id, provider, check.ok, check.message, check.meta);
  revalidatePath("/settings/integrations");
  refresh();
  return check.ok ? { ok: true } : { error: check.message };
}

export async function removeIntegration(provider: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertRole(["admin"]);
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (!isProvider(provider)) return { error: "Fournisseur inconnu." };
  await createAdminClient().from("integrations").delete().eq("org_id", ctx.org.id).eq("provider", provider);
  await audit({ orgId: ctx.org.id, userId: ctx.user.id, action: "integration.removed", entity: "integration", metadata: { provider } });
  revalidatePath("/settings/integrations");
  refresh();
  return { ok: true };
}

// =====================================================================
// Recherches
// =====================================================================

function readCompanyQuery(form: FormData): CompanyQuery | null {
  const domainRaw = text(form, "domain", 300);
  const company = text(form, "company", 200);
  const domain = domainRaw ? extractDomain(domainRaw) : null;
  if (!domain && !company) return null;
  const limit = [10, 25, 50, 100].includes(Number(form.get("limit"))) ? Number(form.get("limit")) : 10;
  return { domain, company, limit };
}

async function doCompanySearch(orgId: string, q: CompanyQuery) {
  const keys = await getProviderKeys(orgId);
  const calls = companyCalls(keys, q);
  if (!calls.length) return { error: NO_PROVIDER };
  const res = await runCalls(calls);
  const runId = await saveRun(orgId, {
    mode: "company", label: `Entreprise : ${q.company ?? ""}${q.company && q.domain ? " — " : ""}${q.domain ?? ""}`,
    params: q, providers: res.providers, errors: res.errors, findings: res.findings, companyId: q.companyId,
  });
  return runId ? { runId, count: res.findings.length, errors: res.errors } : { error: "La recherche n'a pas pu être enregistrée." };
}

export async function runCompanySearch(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const q = readCompanyQuery(form);
  if (!q) return { error: "Indiquez un nom de domaine (ex. entreprise.fr) ou un nom d'entreprise." };
  const res = await doCompanySearch(ctx.org.id, q);
  if (!("runId" in res)) return { error: res.error };
  revalidatePath("/search");
  redirect(`/search/${res.runId}`);
}

async function doPersonSearch(orgId: string, q: PersonQuery) {
  const keys = await getProviderKeys(orgId);
  const calls = personCalls(keys, q);
  if (!calls.length) {
    return { error: q.domain || q.company || q.linkedinUrl ? NO_PROVIDER : "Ajoutez l'entreprise, son domaine ou le profil LinkedIn de la personne." };
  }
  const res = await runCalls(calls);
  const runId = await saveRun(orgId, {
    mode: "person",
    label: `Personne : ${q.firstName} ${q.lastName}`.trim() + (q.company || q.domain ? ` (${q.company ?? q.domain})` : ""),
    params: q, providers: res.providers, errors: res.errors, findings: res.findings, contactId: q.contactId,
  });
  return runId ? { runId } : { error: "La recherche n'a pas pu être enregistrée." };
}

export async function runPersonSearch(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const lastName = text(form, "last_name", 100);
  if (!lastName) return { error: "Le nom de la personne est obligatoire." };
  const linkedinRaw = text(form, "linkedin_url", 500);
  const linkedinUrl = linkedinRaw ? normalizeLinkedin(linkedinRaw) : null;
  if (linkedinRaw && !linkedinUrl) return { error: "Le profil LinkedIn doit être une adresse linkedin.com." };
  const domainRaw = text(form, "domain", 300);
  const res = await doPersonSearch(ctx.org.id, {
    firstName: text(form, "first_name", 100) ?? "", lastName, company: text(form, "company", 200),
    domain: domainRaw ? extractDomain(domainRaw) : null, linkedinUrl,
  });
  if (!("runId" in res)) return { error: res.error };
  revalidatePath("/search");
  redirect(`/search/${res.runId}`);
}

export async function verifyAddress(_prev: ActionResult | undefined, form: FormData): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const email = normalizeEmail(text(form, "email", 254) ?? "");
  if (!email) return { error: "L'adresse e-mail n'est pas valide." };
  const key = (await getProviderKeys(ctx.org.id)).hunter;
  if (!key) return { error: "La vérification utilise Hunter.io, qui n'est pas configuré (Paramètres → Intégrations)." };
  let finding: Finding;
  try {
    const v = await hunterVerify(key, email);
    finding = {
      kind: "email", value: email, domain: extractDomain(email), verification: v.status, confidence: v.score,
      sources: [{ provider: "hunter", label: "Hunter.io (vérification)" }],
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
  const runId = await saveRun(ctx.org.id, { mode: "verify", label: `Vérification : ${email}`, params: { email }, providers: ["hunter"], errors: {}, findings: [finding] });
  if (!runId) return { error: "La vérification n'a pas pu être enregistrée." };
  // Met à jour le statut de cette adresse si elle est déjà dans le CRM.
  const supabase = await createClient();
  await supabase.from("contact_emails").update({ verification_status: finding.verification }).eq("org_id", ctx.org.id).eq("email", email).neq("verification_status", "verified");
  revalidatePath("/search");
  redirect(`/search/${runId}`);
}

/** Depuis une fiche entreprise : trouver ses contacts. */
export async function searchCompanyContacts(companyId: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("id, name, domain").eq("id", companyId).eq("org_id", ctx.org.id).maybeSingle();
  if (!c) return { error: "Entreprise introuvable." };
  const res = await doCompanySearch(ctx.org.id, { domain: c.domain, company: c.name, limit: 10, companyId: c.id });
  if (!("runId" in res)) return { error: res.error };
  redirect(`/search/${res.runId}`);
}

async function loadContact(orgId: string, contactId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("contacts")
    .select("id, first_name, last_name, linkedin_url, companies(name, domain)")
    .eq("id", contactId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!data) return null;
  const company = data.companies as unknown as { name: string; domain: string | null } | null;
  return {
    firstName: data.first_name, lastName: data.last_name, linkedinUrl: data.linkedin_url,
    company: company?.name ?? null, domain: company?.domain ?? null, contactId: data.id,
  } satisfies PersonQuery;
}

/** Depuis une fiche contact : rechercher ses coordonnées (résultats à valider avant ajout). */
export async function searchContact(contactId: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const q = await loadContact(ctx.org.id, contactId);
  if (!q) return { error: "Contact introuvable." };
  const res = await doPersonSearch(ctx.org.id, q);
  if (!("runId" in res)) return { error: res.error };
  redirect(`/search/${res.runId}`);
}

// =====================================================================
// Automatisation par lots
// =====================================================================

/** Exécute une liste de tâches avec au plus `limit` en parallèle. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

export async function batchCompanySearch(_prev: BatchResult | undefined, form: FormData): Promise<BatchResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const ids = form.getAll("company_ids").filter((v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v));
  if (!ids.length) return { error: "Cochez au moins une entreprise." };
  if (ids.length > MAX_BATCH_COMPANIES) return { error: `Pour préserver vos crédits, ${MAX_BATCH_COMPANIES} entreprises au maximum par lancement.` };
  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("id, name, domain").eq("org_id", ctx.org.id).in("id", ids);
  const results = await pool(companies ?? [], 2, async (c) => {
    const res = await doCompanySearch(ctx.org.id, { domain: c.domain, company: c.name, limit: 10, companyId: c.id });
    if (!("runId" in res)) return { label: c.name, note: res.error ?? "Échec" };
    const failed = Object.keys(res.errors ?? {});
    return { label: c.name, href: `/search/${res.runId}`, note: `${res.count ?? 0} résultat${(res.count ?? 0) > 1 ? "s" : ""}${failed.length ? ` — erreur : ${failed.map((p) => PROVIDERS[p as ProviderId].name).join(", ")}` : ""}` };
  });
  revalidatePath("/search");
  return { ok: true, summary: `${results.length} recherche${results.length > 1 ? "s" : ""} terminée${results.length > 1 ? "s" : ""}. Ouvrez chaque résultat pour ajouter les contacts au CRM.`, details: results };
}

/**
 * Complète automatiquement les fiches sélectionnées : les adresses e-mail
 * professionnelles trouvées pour CETTE personne (Hunter.io, ContactOut) sont
 * ajoutées avec leur source et leur statut. Les téléphones et profils restent
 * à valider dans les résultats de recherche.
 */
export async function batchEnrichContacts(_prev: BatchResult | undefined, form: FormData): Promise<BatchResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const ids = form.getAll("contact_ids").filter((v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v));
  if (!ids.length) return { error: "Cochez au moins un contact." };
  if (ids.length > MAX_BATCH_CONTACTS) return { error: `Pour préserver vos crédits, ${MAX_BATCH_CONTACTS} contacts au maximum par lancement.` };
  const keys = await getProviderKeys(ctx.org.id);
  if (!keys.hunter && !keys.contactout) return { error: "L'enrichissement automatique utilise Hunter.io ou ContactOut : configurez au moins l'un des deux (Paramètres → Intégrations)." };
  const supabase = await createClient();
  let added = 0;

  const details = await pool(ids, 2, async (id) => {
    const q = await loadContact(ctx.org.id, id);
    if (!q) return { label: "Contact introuvable", note: "ignoré" };
    const label = `${q.firstName} ${q.lastName}`.trim();
    // Pas de recherche web dans l'automatisation : uniquement les fournisseurs de coordonnées nominatives.
    const calls = personCalls({ hunter: keys.hunter, contactout: keys.contactout }, q);
    if (!calls.length) return { label, href: `/contacts/${id}`, note: "entreprise, domaine ou LinkedIn manquant" };
    const res = await runCalls(calls);
    const runId = await saveRun(ctx.org.id, { mode: "enrich_contact", label: `Enrichissement : ${label}`, params: q, providers: res.providers, errors: res.errors, findings: res.findings, contactId: id });

    const emails = res.findings.filter((f) => f.kind === "email" && f.verification !== "invalid");
    let addedHere = 0;
    for (const f of emails) {
      const { data: exists } = await supabase.from("contact_emails").select("id").eq("org_id", ctx.org.id).eq("email", f.value!).limit(1).maybeSingle();
      if (exists) continue;
      const { count } = await supabase.from("contact_emails").select("id", { count: "exact", head: true }).eq("contact_id", id);
      const { error: insErr } = await supabase.from("contact_emails").insert({
        org_id: ctx.org.id, contact_id: id, email: f.value, is_primary: (count ?? 0) === 0,
        verification_status: f.verification, source: sourceLabel(f.sources), source_url: f.sources.find((s) => s.url)?.url ?? null,
      });
      if (!insErr) addedHere++;
    }
    if (runId && addedHere) {
      await supabase.from("search_results").update({ imported_contact_id: id }).eq("run_id", runId).eq("kind", "email").neq("verification_status", "invalid");
    }
    added += addedHere;
    const errs = Object.keys(res.errors);
    return {
      label, href: runId ? `/search/${runId}` : `/contacts/${id}`,
      note: addedHere ? `${addedHere} adresse${addedHere > 1 ? "s" : ""} ajoutée${addedHere > 1 ? "s" : ""}` : errs.length ? `erreur : ${Object.values(res.errors)[0]}` : "aucune adresse trouvée",
    };
  });

  revalidatePath("/contacts");
  revalidatePath("/dashboard");
  refresh();
  return { ok: true, summary: `${ids.length} contact${ids.length > 1 ? "s" : ""} traité${ids.length > 1 ? "s" : ""}, ${added} adresse${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""}.`, details };
}

/** Vérifie une adresse déjà enregistrée sur un contact (Hunter.io). */
export async function verifyContactEmail(emailId: string): Promise<ActionResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const key = (await getProviderKeys(ctx.org.id)).hunter;
  if (!key) return { error: "Hunter.io n'est pas configuré." };
  const supabase = await createClient();
  const { data: row } = await supabase.from("contact_emails").select("email, contact_id, verification_status").eq("id", emailId).eq("org_id", ctx.org.id).maybeSingle();
  if (!row) return { error: "Adresse introuvable." };
  try {
    const v = await hunterVerify(key, row.email);
    if (row.verification_status !== "verified") {
      await supabase.from("contact_emails").update({ verification_status: v.status }).eq("id", emailId);
    }
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath(`/contacts/${row.contact_id}`);
  refresh();
  return { ok: true };
}

// =====================================================================
// Import des résultats dans le CRM
// =====================================================================

type ResultRow = {
  id: string; kind: "email" | "phone" | "profile"; value: string | null; first_name: string | null; last_name: string | null;
  position: string | null; company_name: string | null; domain: string | null; linkedin_url: string | null;
  sources: FindingSource[]; verification_status: VerificationStatus; imported_contact_id: string | null;
};

async function importRows(orgId: string, runId: string, ids: string[] | null) {
  const supabase = await createClient();
  const { data: run } = await supabase.from("search_runs").select("id, contact_id, company_id").eq("id", runId).eq("org_id", orgId).maybeSingle();
  if (!run) return { error: "Recherche introuvable." };
  let q = supabase.from("search_results").select("*").eq("run_id", runId).is("imported_contact_id", null);
  if (ids) q = q.in("id", ids);
  const { data: rows } = await q;
  let created = 0, enriched = 0, skipped = 0;

  for (const r of (rows ?? []) as ResultRow[]) {
    let contactId: string | null = null;

    // 1. Coordonnée déjà présente dans le CRM → simple lien.
    if (r.kind === "email" && r.value) {
      const { data: owner } = await supabase.from("contact_emails").select("contact_id").eq("org_id", orgId).eq("email", r.value).limit(1).maybeSingle();
      if (owner) {
        await supabase.from("search_results").update({ imported_contact_id: owner.contact_id }).eq("id", r.id);
        skipped++;
        continue;
      }
    }

    // 2. Recherche lancée depuis une fiche : on complète cette fiche.
    if (run.contact_id && r.kind !== "profile") contactId = run.contact_id;

    // 3. Sinon : retrouver ou créer l'entreprise puis la personne.
    if (!contactId) {
      if (!r.last_name && r.kind !== "profile") { skipped++; continue; } // adresse sans titulaire connu : à rattacher manuellement
      let companyId: string | null = run.company_id;
      if (!companyId && (r.domain || r.company_name)) {
        const { data: byDomain } = r.domain
          ? await supabase.from("companies").select("id").eq("org_id", orgId).eq("domain", r.domain).maybeSingle()
          : { data: null };
        const { data: byName } = !byDomain && r.company_name
          ? await supabase.from("companies").select("id").eq("org_id", orgId).ilike("name", exact(r.company_name)).limit(1).maybeSingle()
          : { data: null };
        companyId = byDomain?.id ?? byName?.id ?? null;
        if (!companyId) {
          const { data: c } = await supabase.from("companies").insert({ org_id: orgId, name: r.company_name ?? r.domain!, domain: r.domain }).select("id").single();
          companyId = c?.id ?? null;
        }
      }
      if (r.last_name) {
        let find = supabase.from("contacts").select("id").eq("org_id", orgId).ilike("last_name", exact(r.last_name)).ilike("first_name", r.first_name ? exact(r.first_name) : "%");
        find = companyId ? find.eq("company_id", companyId) : find.is("company_id", null);
        const { data: same } = await find.limit(1).maybeSingle();
        contactId = same?.id ?? null;
      }
      if (!contactId) {
        const { data: c, error: cErr } = await supabase.from("contacts").insert({
          org_id: orgId, company_id: companyId, first_name: r.first_name ?? "", last_name: r.last_name ?? "(nom inconnu)",
          job_title: r.position?.slice(0, 150) ?? null, linkedin_url: r.linkedin_url,
          status: r.kind === "profile" ? "identified" : "details_found",
        }).select("id").single();
        if (cErr || !c) { skipped++; continue; }
        contactId = c.id;
        created++;
      } else {
        enriched++;
      }
    } else {
      enriched++;
    }

    // 4. Ajout de la coordonnée, avec sa source et son statut.
    const source = sourceLabel(r.sources);
    const sourceUrl = r.sources.find((s) => s.url)?.url ?? null;
    if (r.kind === "email" && r.value) {
      const { count } = await supabase.from("contact_emails").select("id", { count: "exact", head: true }).eq("contact_id", contactId);
      await supabase.from("contact_emails").insert({ org_id: orgId, contact_id: contactId, email: r.value, is_primary: (count ?? 0) === 0, verification_status: r.verification_status, source, source_url: sourceUrl });
    } else if (r.kind === "phone" && r.value) {
      const { count } = await supabase.from("contact_phones").select("id", { count: "exact", head: true }).eq("contact_id", contactId);
      await supabase.from("contact_phones").insert({ org_id: orgId, contact_id: contactId, phone: r.value, kind: "other", is_primary: (count ?? 0) === 0, verification_status: r.verification_status, source, source_url: sourceUrl });
    } else if (r.kind === "profile" && r.linkedin_url) {
      await supabase.from("contacts").update({ linkedin_url: r.linkedin_url }).eq("id", contactId).is("linkedin_url", null);
    }
    await supabase.from("search_results").update({ imported_contact_id: contactId }).eq("id", r.id);
  }
  return { created, enriched, skipped };
}

function importMessage(r: { created: number; enriched: number; skipped: number }) {
  const parts = [];
  if (r.created) parts.push(`${r.created} contact${r.created > 1 ? "s" : ""} créé${r.created > 1 ? "s" : ""}`);
  if (r.enriched) parts.push(`${r.enriched} coordonnée${r.enriched > 1 ? "s" : ""} ajoutée${r.enriched > 1 ? "s" : ""} à des fiches existantes`);
  if (r.skipped) parts.push(`${r.skipped} ignorée${r.skipped > 1 ? "s" : ""} (déjà présente ou sans titulaire identifié)`);
  return parts.join(", ") || "Rien à ajouter.";
}

export async function importResults(runId: string, _prev: BatchResult | undefined, form: FormData): Promise<BatchResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  const ids = form.getAll("ids").filter((v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v));
  if (!ids.length) return { error: "Cochez au moins un résultat." };
  const res = await importRows(ctx.org.id, runId, ids);
  if ("error" in res) return { error: res.error };
  revalidatePath(`/search/${runId}`);
  revalidatePath("/contacts");
  revalidatePath("/companies");
  revalidatePath("/dashboard");
  refresh();
  return { ok: true, summary: importMessage(res) };
}

export async function importOne(runId: string, resultId: string): Promise<BatchResult> {
  const { ctx, error } = await member();
  if (!ctx) return { error };
  if (!/^[0-9a-f-]{36}$/.test(resultId)) return { error: "Résultat inconnu." };
  const res = await importRows(ctx.org.id, runId, [resultId]);
  if ("error" in res) return { error: res.error };
  revalidatePath(`/search/${runId}`);
  revalidatePath("/contacts");
  refresh();
  return { ok: true, summary: importMessage(res) };
}
