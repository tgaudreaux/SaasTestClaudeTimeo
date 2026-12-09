import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generatePassword } from "@/lib/password";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;

export const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: PUB } })
  .then((r) => r.ok)
  .catch(() => false);
export const admin = createClient(URL, SECRET, { auth: { persistSession: false } });

export type TestUser = { userId: string; client: SupabaseClient };
const tag = Math.random().toString(36).slice(2, 8);
const createdUsers: string[] = [];
const createdOrgs: string[] = [];

export async function makeOrg(name: string): Promise<string> {
  const { data, error } = await admin.from("organizations").insert({ name, slug: `${name.toLowerCase()}-${tag}` }).select("id").single();
  if (error) throw error;
  createdOrgs.push(data.id);
  return data.id;
}

export async function makeUser(orgId: string, label: string, role: "admin" | "manager" | "sales"): Promise<TestUser> {
  const email = `${label.toLowerCase()}-${tag}@test.prospectflow.test`;
  const password = generatePassword();
  const { data: u, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  createdUsers.push(u.user.id);
  await admin.from("organization_members").insert({ org_id: orgId, user_id: u.user.id, role });
  const client = createClient(URL, PUB, { auth: { persistSession: false } });
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { userId: u.user.id, client };
}

export async function cleanup() {
  for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
  if (createdOrgs.length) await admin.from("organizations").delete().in("id", createdOrgs);
}
