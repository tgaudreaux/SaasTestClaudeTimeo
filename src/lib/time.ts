import "server-only";
import { io } from "next/cache";

/** Repères temporels calculés à chaque requête (jamais figés au build). */
export async function timeMarks(daysBack: number) {
  await io();
  const now = Date.now();
  return {
    since: new Date(now - daysBack * 86_400_000).toISOString(),
    today: new Date(now).toISOString().slice(0, 10),
  };
}
