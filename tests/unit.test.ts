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
