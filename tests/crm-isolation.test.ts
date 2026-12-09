/** Sécurité du CRM : isolation entre entreprises, droits par rôle, traçabilité. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, makeOrg, makeUser, reachable, type TestUser } from "./helpers";

describe.skipIf(!reachable)("CRM — sécurité des données", () => {
  let orgA: string, orgB: string;
  let a: TestUser, aSales: TestUser, b: TestUser;
  let companyA: string, contactA: string, companyB: string;

  beforeAll(async () => {
    orgA = await makeOrg("CrmA");
    orgB = await makeOrg("CrmB");
    a = await makeUser(orgA, "crm-a-admin", "admin");
    aSales = await makeUser(orgA, "crm-a-sales", "sales");
    b = await makeUser(orgB, "crm-b-admin", "admin");

    const c1 = await a.client.from("companies").insert({ org_id: orgA, name: "Alpha Industrie", domain: "alpha.fr" }).select("id").single();
    companyA = c1.data!.id;
    const p1 = await aSales.client.from("contacts").insert({ org_id: orgA, company_id: companyA, first_name: "Jean", last_name: "Durand" }).select("id").single();
    contactA = p1.data!.id;
    await aSales.client.from("contact_emails").insert({ org_id: orgA, contact_id: contactA, email: "j.durand@alpha.fr", is_primary: true });
    const c2 = await b.client.from("companies").insert({ org_id: orgB, name: "Beta SA" }).select("id").single();
    companyB = c2.data!.id;
  });
  afterAll(cleanup);

  it("les membres créent et lisent le CRM de leur entreprise", () => {
    expect(companyA).toBeTruthy();
    expect(contactA).toBeTruthy();
  });

  it("B ne voit aucune donnée CRM de A", async () => {
    for (const table of ["companies", "contacts", "contact_emails", "notes"]) {
      const { data } = await b.client.from(table).select("id").eq("org_id", orgA);
      expect(data, table).toHaveLength(0);
    }
  });

  it("B ne peut pas créer de données dans l'entreprise A", async () => {
    const { error } = await b.client.from("companies").insert({ org_id: orgA, name: "Intrus" });
    expect(error).not.toBeNull();
  });

  it("impossible de rattacher un contact de A à une entreprise de B", async () => {
    const { error } = await a.client.from("contacts").insert({ org_id: orgA, company_id: companyB, last_name: "Mélange" });
    expect(error).not.toBeNull();
  });

  it("impossible d'attribuer un prospect à un non-membre", async () => {
    const { error } = await a.client.from("companies").update({ owner_id: b.userId }).eq("id", companyA);
    expect(error).not.toBeNull();
  });

  it("le créateur est enregistré par la base, pas par le navigateur", async () => {
    const { data } = await aSales.client
      .from("companies").insert({ org_id: orgA, name: "Faux auteur", created_by: a.userId }).select("created_by").single();
    expect(data!.created_by).toBe(aSales.userId);
  });

  it("un seul e-mail principal par contact", async () => {
    const { error } = await aSales.client.from("contact_emails").insert({ org_id: orgA, contact_id: contactA, email: "jean@alpha.fr", is_primary: true });
    expect(error).not.toBeNull();
  });

  it("la provenance d'un e-mail ne peut pas être réécrite", async () => {
    const { error } = await aSales.client.from("contact_emails").update({ source: "Hunter.io" }).eq("contact_id", contactA);
    expect(error).not.toBeNull();
  });

  it("un changement de statut est inscrit dans la timeline et ne peut pas être effacé", async () => {
    await aSales.client.from("contacts").update({ status: "interested" }).eq("id", contactA);
    const { data } = await aSales.client.from("notes").select("id, kind, body").eq("contact_id", contactA);
    const change = data!.find((n) => n.kind === "status_change");
    expect(change?.body).toBe("new→interested");
    await a.client.from("notes").delete().eq("id", change!.id);
    const still = await admin.from("notes").select("id").eq("id", change!.id);
    expect(still.data).toHaveLength(1);
  });

  it("un commercial ne peut pas supprimer une entreprise ; un administrateur oui", async () => {
    const tmp = await a.client.from("companies").insert({ org_id: orgA, name: "À supprimer" }).select("id").single();
    await aSales.client.from("companies").delete().eq("id", tmp.data!.id);
    expect((await admin.from("companies").select("id").eq("id", tmp.data!.id)).data).toHaveLength(1);
    await a.client.from("companies").delete().eq("id", tmp.data!.id);
    expect((await admin.from("companies").select("id").eq("id", tmp.data!.id)).data).toHaveLength(0);
  });

  it("une note met à jour la dernière interaction de l'entreprise", async () => {
    await aSales.client.from("notes").insert({ org_id: orgA, contact_id: contactA, kind: "call", body: "Appel de découverte" });
    const { data } = await admin.from("companies").select("last_interaction_at").eq("id", companyA).single();
    expect(data!.last_interaction_at).not.toBeNull();
  });
});
