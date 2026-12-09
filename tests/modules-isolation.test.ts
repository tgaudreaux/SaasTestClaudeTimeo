/** Sécurité des nouveaux modules : clés API inaccessibles, isolation entre entreprises. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, makeOrg, makeUser, reachable, type TestUser } from "./helpers";

describe.skipIf(!reachable)("Modules — sécurité des données", () => {
  let orgA: string, orgB: string;
  let a: TestUser, aSales: TestUser, b: TestUser;
  let runA: string, templateA: string;

  beforeAll(async () => {
    orgA = await makeOrg("ModA");
    orgB = await makeOrg("ModB");
    a = await makeUser(orgA, "mod-a-admin", "admin");
    aSales = await makeUser(orgA, "mod-a-sales", "sales");
    b = await makeUser(orgB, "mod-b-admin", "admin");
    await admin.from("integrations").insert({ org_id: orgA, provider: "hunter", secret: "v1:x:y:z", key_hint: "…abcd" });
    const run = await a.client.from("search_runs").insert({ org_id: orgA, mode: "company", label: "Test" }).select("id").single();
    runA = run.data!.id;
    await a.client.from("search_results").insert({ org_id: orgA, run_id: runA, kind: "email", value: "x@alpha.fr" });
    const t = await a.client.from("email_templates").insert({ org_id: orgA, name: "Premier contact", subject: "Bonjour", body: "Texte" }).select("id").single();
    templateA = t.data!.id;
  });
  afterAll(cleanup);

  it("les clés API ne sont lisibles par AUCUN utilisateur, même administrateur", async () => {
    const { data, error } = await a.client.from("integrations").select("secret");
    expect(data ?? []).toHaveLength(0);
    expect(error).not.toBeNull();
  });

  it("B ne voit rien des recherches, modèles, tâches, e-mails et campagnes de A", async () => {
    for (const table of ["search_runs", "search_results", "email_templates", "attachments", "tasks", "campaigns", "campaign_members", "email_messages"]) {
      const { data } = await b.client.from(table).select("id").eq("org_id", orgA);
      expect(data ?? [], table).toHaveLength(0);
    }
  });

  it("B ne peut pas ajouter de résultat à une recherche de A", async () => {
    const { error } = await b.client.from("search_results").insert({ org_id: orgB, run_id: runA, kind: "email", value: "intrus@b.fr" });
    expect(error).not.toBeNull();
  });

  it("un commercial ne peut pas modifier le modèle d'un autre", async () => {
    const { data } = await aSales.client.from("email_templates").update({ name: "Modifié" }).eq("id", templateA).select("id");
    expect(data ?? []).toHaveLength(0);
  });

  it("une campagne de B ne peut pas utiliser un modèle de A", async () => {
    const { error } = await b.client.from("campaigns").insert({ org_id: orgB, name: "Mélange", template_id: templateA });
    expect(error).not.toBeNull();
  });

  it("le stockage des pièces jointes est privé", async () => {
    const { data } = await admin.storage.getBucket("attachments");
    expect(data?.public).toBe(false);
    const { error } = await a.client.storage.from("attachments").upload(`${orgA}/direct.txt`, new Blob(["x"]));
    expect(error).not.toBeNull();
  });
});
