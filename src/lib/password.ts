import { randomInt } from "node:crypto";

/** Règles de mot de passe, alignées sur la configuration Supabase Auth. */
export const PASSWORD_MIN_LENGTH = 12;

export function passwordIssues(password: string): string[] {
  const issues: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) issues.push(`au moins ${PASSWORD_MIN_LENGTH} caractères`);
  if (!/[a-z]/.test(password)) issues.push("une lettre minuscule");
  if (!/[A-Z]/.test(password)) issues.push("une lettre majuscule");
  if (!/[0-9]/.test(password)) issues.push("un chiffre");
  if (password.length > 128) issues.push("128 caractères maximum");
  return issues;
}

const LOWER = "abcdefghijkmnopqrstuvwxyz"; // sans "l" (confusion avec 1)
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sans "I" et "O"
const DIGITS = "23456789"; // sans 0 et 1
const SYMBOLS = "-_.!?@#%+=";

/** Génère un mot de passe provisoire aléatoire (générateur cryptographique). */
export function generatePassword(length = 18): string {
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const chars = [
    LOWER[randomInt(LOWER.length)],
    UPPER[randomInt(UPPER.length)],
    DIGITS[randomInt(DIGITS.length)],
    SYMBOLS[randomInt(SYMBOLS.length)],
  ];
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  // Mélange de Fisher-Yates
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
