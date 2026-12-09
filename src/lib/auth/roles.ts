export type MemberRole = "admin" | "manager" | "sales";

export const ROLE_LABELS: Record<MemberRole, string> = {
  admin: "Administrateur",
  manager: "Responsable commercial",
  sales: "Commercial",
};

export const ROLES: MemberRole[] = ["admin", "manager", "sales"];

export function isRole(value: unknown): value is MemberRole {
  return typeof value === "string" && (ROLES as string[]).includes(value);
}
