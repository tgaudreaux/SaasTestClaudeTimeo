/** Recherche de contacts : conversion des réponses fournisseurs, fusion, modèles d'e-mails. */
import { describe, expect, it } from "vitest";
import { hunterStatus, parseBrave, parseContactOut, parseHunterDomainSearch, parseHunterEmailFinder } from "@/lib/search/parse";
import { combineVerification, mergeFindings } from "@/lib/search/merge";
import { mailtoHref, renderTemplate } from "@/lib/modules/template";

const hunterBody = {
  data: {
    domain: "alpha.fr",
    organization: "Alpha",
    emails: [
      {
        value: "Jean.Durand@alpha.fr", type: "personal", confidence: 94, first_name: "Jean", last_name: "Durand",
        position: "Directeur commercial", linkedin: "https://www.linkedin.com/in/jean-durand", phone_number: null,
        sources: [{ uri: "https://alpha.fr/equipe" }], verification: { status: "valid" },
      },
      { value: "pas-une-adresse", confidence: 50 },
      { value: "contact@alpha.fr", confidence: 70, verification: { status: "accept_all" }, sources: [] },
    ],
  },
};

describe("Hunter.io", () => {
  it("convertit la recherche par domaine sans rien inventer", () => {
    const { findings, organization } = parseHunterDomainSearch(hunterBody);
    expect(organization).toBe("Alpha");
    expect(findings.map((f) => f.value)).toEqual(["jean.durand@alpha.fr", "contact@alpha.fr"]);
    expect(findings[0]).toMatchObject({ verification: "provider_valid", confidence: 94, lastName: "Durand", linkedinUrl: "https://www.linkedin.com/in/jean-durand" });
    expect(findings[0].sources[0].url).toBe("https://alpha.fr/equipe");
    expect(findings[1].verification).toBe("uncertain");
  });
  it("« valide » chez Hunter n'est jamais « Vérifié »", () => {
    expect(hunterStatus("valid")).toBe("provider_valid");
    expect(hunterStatus("invalid")).toBe("invalid");
    expect(hunterStatus(undefined)).toBe("unverified");
  });
  it("e-mail introuvable → aucun résultat", () => {
    expect(parseHunterEmailFinder({ data: { email: null, score: 0 } })).toEqual([]);
  });
});

describe("ContactOut", () => {
  it("garde les adresses professionnelles et ignore les personnelles", () => {
    const f = parseContactOut({
      status_code: 200,
      profile: { full_name: "Inès Martin", email: ["ines@gmail.com", "ines.martin@lumiere.fr"], personal_email: ["ines@gmail.com"], work_email: ["ines.martin@lumiere.fr"], phone: ["+33 6 12 34 56 78"] },
    });
    expect(f.filter((x) => x.kind === "email").map((x) => x.value)).toEqual(["ines.martin@lumiere.fr"]);
    expect(f.find((x) => x.kind === "phone")?.value).toBe("+33612345678");
    expect(f[0]).toMatchObject({ firstName: "Inès", lastName: "Martin", verification: "unverified" });
  });
  it("profil vide → aucun résultat", () => {
    expect(parseContactOut({ status_code: 200, profile: [] })).toEqual([]);
  });
});

describe("Recherche web", () => {
  const body = {
    web: {
      results: [
        { title: "Jean Durand - Directeur commercial - Alpha | LinkedIn", url: "https://fr.linkedin.com/in/jean-durand", description: "Lyon" },
        { title: "Contact", url: "https://alpha.fr/contact", description: "Écrivez à <strong>contact@alpha.fr</strong> ou jobs@autre.com." },
      ],
    },
  };
  it("extrait les profils publics et les adresses publiées avec leur page source", () => {
    const f = parseBrave(body, { onlyDomain: "alpha.fr" });
    expect(f.find((x) => x.kind === "profile")).toMatchObject({ firstName: "Jean", lastName: "Durand", position: "Directeur commercial", companyName: "Alpha" });
    const emails = f.filter((x) => x.kind === "email");
    expect(emails.map((x) => x.value)).toEqual(["contact@alpha.fr"]);
    expect(emails[0].sources[0].url).toBe("https://alpha.fr/contact");
    expect(emails[0].verification).toBe("unverified");
  });
});

describe("Fusion des résultats", () => {
  it("une adresse trouvée par deux sources n'apparaît qu'une fois, avec les deux sources", () => {
    const hunter = parseHunterDomainSearch(hunterBody).findings;
    const web = parseBrave({ web: { results: [{ title: "Équipe", url: "https://annuaire.fr/alpha", description: "jean.durand@alpha.fr" }] } });
    const merged = mergeFindings([...hunter, ...web]);
    const jean = merged.filter((m) => m.value === "jean.durand@alpha.fr");
    expect(jean).toHaveLength(1);
    expect(jean[0].sources.map((s) => s.label)).toEqual(["Hunter.io", "Recherche web"]);
    expect(jean[0].lastName).toBe("Durand");
  });
  it("un profil déjà couvert par une adresse (même LinkedIn) est regroupé", () => {
    const hunter = parseHunterDomainSearch(hunterBody).findings;
    const web = parseBrave({ web: { results: [{ title: "Jean Durand - Directeur | LinkedIn", url: "https://www.linkedin.com/in/jean-durand" }] } });
    expect(mergeFindings([...hunter, ...web]).filter((f) => f.kind === "profile")).toHaveLength(0);
  });
  it("sources contradictoires → « Incertain »", () => {
    expect(combineVerification("provider_valid", "invalid")).toBe("uncertain");
    expect(combineVerification("unverified", "provider_valid")).toBe("provider_valid");
    expect(combineVerification("unverified", "invalid")).toBe("invalid");
  });
});

describe("Modèles d'e-mails", () => {
  it("remplace les variables renseignées et signale les manquantes", () => {
    const r = renderTemplate("Bonjour {{prenom}}, chez {{ entreprise }} ? {{poste}} {{inconnue}}", { prenom: "Inès", entreprise: "Lumière", poste: "" });
    expect(r.text).toBe("Bonjour Inès, chez Lumière ? {{poste}} {{inconnue}}");
    expect(r.missing).toEqual(["poste", "inconnue"]);
  });
  it("prépare un lien mailto correctement encodé", () => {
    expect(mailtoHref("a.b@c.fr", "Objet & co", "Ligne 1\nLigne 2")).toBe("mailto:a.b@c.fr?subject=Objet%20%26%20co&body=Ligne%201%0ALigne%202");
  });
});
