import { describe, expect, it } from "vitest";
import { generatePassword, passwordIssues } from "@/lib/password";
import { safeNext } from "@/lib/auth/safe-redirect";
import { applyRemember } from "@/lib/supabase/cookies";

describe("mots de passe", () => {
  it("génère des mots de passe conformes, tous différents", () => {
    const set = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(passwordIssues(p)).toEqual([]);
      expect(p).toHaveLength(18);
      set.add(p);
    }
    expect(set.size).toBe(200);
  });

  it("refuse les mots de passe faibles", () => {
    expect(passwordIssues("court1A")).toContain("au moins 12 caractères");
    expect(passwordIssues("toutenminuscule1")).toContain("une lettre majuscule");
    expect(passwordIssues("SansChiffreDuTout")).toContain("un chiffre");
    expect(passwordIssues("UnBonMotDePasse2026")).toEqual([]);
  });
});

describe("redirections après connexion", () => {
  it("accepte uniquement les chemins internes", () => {
    expect(safeNext("/settings/members")).toBe("/settings/members");
    expect(safeNext("https://pirate.example")).toBe("/dashboard");
    expect(safeNext("//pirate.example")).toBe("/dashboard");
    expect(safeNext("/\\pirate.example")).toBe("/dashboard");
    expect(safeNext(undefined)).toBe("/dashboard");
  });
});

describe("Rester connecté", () => {
  it("cookie persistant uniquement si l'option est cochée", () => {
    const opts = { maxAge: 3600, path: "/" };
    expect(applyRemember(opts, true).maxAge).toBe(3600);
    expect(applyRemember(opts, false).maxAge).toBeUndefined();
    // une suppression de cookie reste une suppression
    expect(applyRemember({ maxAge: 0 }, false).maxAge).toBe(0);
  });
});

import { extractDomain, formatPhone, normalizeEmail, normalizeLinkedin, normalizePhone, normalizeWebsite, searchTerm } from "@/lib/crm/normalize";

describe("nettoyage des coordonnées", () => {
  it("e-mails", () => {
    expect(normalizeEmail("  Jean.Dupont@Exemple.FR ")).toBe("jean.dupont@exemple.fr");
    expect(normalizeEmail("pas-un-email")).toBeNull();
    expect(normalizeEmail("a@b")).toBeNull();
  });
  it("téléphones", () => {
    expect(normalizePhone("06 12 34 56 78")).toBe("0612345678");
    expect(normalizePhone("+33 (0)6 12.34.56.78")).toBe("+33612345678");
    expect(normalizePhone("0033 6 12 34 56 78")).toBe("+33612345678");
    expect(normalizePhone("12")).toBeNull();
    expect(formatPhone("+33612345678")).toBe("+33 6 12 34 56 78");
    expect(formatPhone("0612345678")).toBe("06 12 34 56 78");
  });
  it("domaines et sites", () => {
    expect(extractDomain("https://www.Exemple.fr/contact?x=1")).toBe("exemple.fr");
    expect(extractDomain("jean@exemple.com")).toBe("exemple.com");
    expect(extractDomain("exemple")).toBeNull();
    expect(normalizeWebsite("exemple.fr")).toBe("https://exemple.fr");
    expect(normalizeWebsite("javascript:alert(1)")).toBeNull();
  });
  it("LinkedIn uniquement", () => {
    expect(normalizeLinkedin("linkedin.com/in/jean-dupont/")).toBe("https://linkedin.com/in/jean-dupont");
    expect(normalizeLinkedin("https://fr.linkedin.com/in/jean")).toBe("https://fr.linkedin.com/in/jean");
    expect(normalizeLinkedin("https://evil.com/linkedin.com/in/x")).toBeNull();
  });
  it("recherche : caractères de syntaxe retirés", () => {
    expect(searchTerm("dupont,or(id.eq.1)")).toBe("dupont or id.eq.1");
  });
});
