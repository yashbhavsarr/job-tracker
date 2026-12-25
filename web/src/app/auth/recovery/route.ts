import type { NextRequest } from "next/server";
import { emailSchema } from "@/features/auth/validation";
import { createClient } from "@/lib/supabase/server";
import { authResponse, postOrigin, rateLimited } from "@/server/auth-request";
import { recoveryConfigured } from "@/server/recovery";

export async function POST(request: NextRequest) {
  const origin = postOrigin(request);
  if (!origin) return authResponse({ error: "Request denied." }, 403);
  const input = await request.json().catch(() => null);
  const email = emailSchema.safeParse(input?.email);
  if (!email.success) return authResponse({ error: "Enter a valid email address." }, 400);
  const unavailable = "Password recovery is unavailable. Please try again later.";
  if (!recoveryConfigured()) return authResponse({ error: unavailable }, 503);

  try {
    const client = await createClient();
    if (await rateLimited()) return authResponse({ error: "Wait a minute before requesting another link." }, 429);
    const { error } = await client.auth.resetPasswordForEmail(email.data, { redirectTo: origin });
    if (error?.status === 429 || error?.code === "over_email_send_rate_limit") {
      return authResponse({ error: "Too many requests. Try again later." }, 429);
    }
    if (error && error.code !== "user_not_found") return authResponse({ error: unavailable }, 503);
    return authResponse({ accepted: true });
  } catch {
    return authResponse({ error: unavailable }, 503);
  }
}
