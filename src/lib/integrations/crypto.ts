import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Chiffrement des clés API (AES-256-GCM) avant stockage en base.
 * La clé de chiffrement vient de INTEGRATIONS_ENCRYPTION_KEY (32 octets en base64)
 * ou, à défaut, est dérivée de SUPABASE_SECRET_KEY : elle n'est jamais en base
 * ni dans le navigateur.
 */
function masterKey(): Buffer {
  const explicit = process.env.INTEGRATIONS_ENCRYPTION_KEY;
  if (explicit) {
    const key = Buffer.from(explicit, "base64");
    if (key.length !== 32) throw new Error("INTEGRATIONS_ENCRYPTION_KEY doit contenir 32 octets encodés en base64.");
    return key;
  }
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Variable d'environnement manquante : SUPABASE_SECRET_KEY");
  return Buffer.from(hkdfSync("sha256", secret, "prospect-flow", "integrations-v1", 32));
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

/** Renvoie null si la valeur est illisible (clé de chiffrement changée, donnée altérée). */
export function decryptSecret(stored: string): string | null {
  const [v, iv, tag, data] = stored.split(":");
  if (v !== "v1" || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export const keyHint = (key: string) => `…${key.slice(-4)}`;
