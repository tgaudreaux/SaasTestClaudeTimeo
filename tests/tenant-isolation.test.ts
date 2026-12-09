/**
 * Tests d'isolation entre entreprises (Row Level Security), contre la base Supabase locale.
 * Prérequis : `npx supabase start`. Les tests sont ignorés si la base est injoignable.
 */
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generatePassword } from "@/lib/password";

// En mode test, Next.js ignore .env.local : on le charge explicitement.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;

const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: PUB } }).then((r) => r.ok).catch(() => false);
const admin = createClient(URL, SECRET, { auth: { persistSession: false } });
const tag = Math.random().toString(36).slice(2, 8);

type Tenant = { orgId: string; userId: string; email: string; client: SupabaseClient };
const created: { orgs: string[]; users: string[] } = { orgs: [], users: [] };

async function makeTenant(name: string, role: "admin" | "sales"): Promise<Tenant> {
  const { data: org } = await admin.from("organizations").insert({ name, slug: `${name.toLowerCase()}-${tag}` }).select("id").single();
  const email = `${name.toLowerCase()}-${tag}@test.prospectflow.test`;
  const password = generatePassword();
  const { data: u } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  created.orgs.push(org!.id);
  created.users.push(u.user!.id);
  await admin.from("organization_members").insert({ org_id: org!.id, user_id: u.user!.id, role });
  await admin.from("audit_logs").insert({ org_id: org!.id, user_id: u.user!.id, action: "test.secret" });
  const client = createClient(URL, PUB, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { orgId: org!.id, userId: u.user!.id, email, client };
}

describe.skipIf(!reachable)("isolation multi-entreprises (RLS)", () => {
  let a: Tenant;
  let b: Tenant;
  let bSales: Tenant;

  beforeAll(async () => {
    a = await makeTenant("Alpha", "admin");
    b = await makeTenant("Beta", "admin");
    bSales = await makeTenant("BetaSales", "sales");
    // bSales devient commercial dans l'entreprise Beta
    await admin.from("organization_members").insert({ org_id: b.orgId, user_id: bSales.userId, role: "sales" });
  });

  afterAll(async () => {
    for (const id of created.users) await admin.auth.admin.deleteUser(id);
    if (created.orgs.length) await admin.from("organizations").delete().in("id", created.orgs);
  });

  it("un visiteur non connecté ne voit rien", async () => {
    const anon = createClient(URL, PUB, { auth: { persistSession: false } });
    const { data } = await anon.from("organizations").select("id");
    expect(data ?? []).toHaveLength(0);
  });

  it("A ne voit que sa propre entreprise", async () => {
    const { data } = await a.client.from("organizations").select("id");
    expect(data!.map((o) => o.id)).toEqual([a.orgId]);
  });

  it("A ne voit ni les membres, ni les profils, ni le journal de B", async () => {
    const members = await a.client.from("organization_members").select("org_id").eq("org_id", b.orgId);
    expect(members.data).toHaveLength(0);
    const profile = await a.client.from("profiles").select("id").eq("id", b.userId);
    expect(profile.data).toHaveLength(0);
    const logs = await a.client.from("audit_logs").select("id").eq("org_id", b.orgId);
    expect(logs.data).toHaveLength(0);
  });

  it("A ne peut pas s'ajouter dans l'entreprise B", async () => {
    const { error } = await a.client.from("organization_members").insert({ org_id: b.orgId, user_id: a.userId, role: "admin" });
    expect(error).not.toBeNull();
  });

  it("A ne peut pas renommer l'entreprise B", async () => {
    await a.client.from("organizations").update({ name: "Piratée" }).eq("id", b.orgId);
    const { data } = await admin.from("organizations").select("name").eq("id", b.orgId).single();
    expect(data!.name).toBe("Beta");
  });

  it("un commercial ne peut ni modifier l'entreprise ni changer son rôle", async () => {
    await bSales.client.from("organizations").update({ name: "Modifiée" }).eq("id", b.orgId);
    await bSales.client.from("organization_members").update({ role: "admin" }).eq("user_id", bSales.userId).eq("org_id", b.orgId);
    const org = await admin.from("organizations").select("name").eq("id", b.orgId).single();
    const m = await admin.from("organization_members").select("role").eq("user_id", bSales.userId).eq("org_id", b.orgId).single();
    expect(org.data!.name).toBe("Beta");
    expect(m.data!.role).toBe("sales");
  });

  it("un commercial ne lit pas le journal d'activité", async () => {
    const { data } = await bSales.client.from("audit_logs").select("id").eq("org_id", b.orgId);
    expect(data).toHaveLength(0);
  });

  it("un utilisateur ne peut pas lever lui-même l'obligation de changer son mot de passe", async () => {
    const { error } = await a.client.from("profiles").update({ must_change_password: false }).eq("id", a.userId);
    expect(error).not.toBeNull();
  });

  it("les tentatives de connexion ne sont jamais lisibles depuis le navigateur", async () => {
    const { data, error } = await a.client.from("login_attempts").select("id");
    expect(error ?? (data && data.length === 0)).toBeTruthy();
  });

  it("le journal d'activité ne peut pas être falsifié depuis le navigateur", async () => {
    const { error } = await a.client.from("audit_logs").insert({ org_id: a.orgId, action: "fake" });
    expect(error).not.toBeNull();
  });
});
