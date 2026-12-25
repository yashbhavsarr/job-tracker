import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sessionCookies } from "@/lib/supabase/config";
import type { verifiedAccount } from "@/lib/supabase/session";

type Account = NonNullable<Awaited<ReturnType<typeof verifiedAccount>>>;
const cookieName = "jobtrack-recovery";
const lifetime = 600;

export function recoveryConfigured() {
  return /^[a-f0-9]{64}$/i.test(process.env.AUTH_RECOVERY_SECRET ?? "");
}

function signature(user: Account, expires: number) {
  const secret = process.env.AUTH_RECOVERY_SECRET;
  if (!secret || !recoveryConfigured()) throw new Error("Recovery unavailable");
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(JSON.stringify(["password-recovery", user.id, user.sessionId, user.updatedAt, expires]))
    .digest();
}

export async function grantRecovery(user: Account) {
  const expires = Math.floor(Date.now() / 1000) + lifetime;
  const value = expires + "." + signature(user, expires).toString("hex");
  (await cookies()).set(cookieName, value, { ...sessionCookies, httpOnly: true, maxAge: lifetime });
}

export async function hasRecovery(user: Account) {
  const value = (await cookies()).get(cookieName)?.value;
  if (!value || !recoveryConfigured() || !/^\d{10}\.([a-f0-9]{64})$/.test(value)) return false;
  const [expires, mac] = value.split(".");
  if (Number(expires) <= Date.now() / 1000) return false;
  return timingSafeEqual(Buffer.from(mac, "hex"), signature(user, Number(expires)));
}

export async function clearRecovery() {
  (await cookies()).delete(cookieName);
}
