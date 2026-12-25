import type { NextRequest } from "next/server";

import { postOrigin, rateLimited } from "@/server/auth-request";
import { createClient } from "@/lib/supabase/server";

import { emailSchema, registrationSchema, type Registration } from "@/features/auth/validation";

const unavailable = "Registration is unavailable right now. Please try again later.";

async function requestEmail(origin: string, email: string, signup?: Registration) {
  try {

    const client = await createClient();
    if (await rateLimited()) return { error: "Please wait a minute before requesting another email." };

    const options = { emailRedirectTo: origin };
    const { data, error } = signup
      ? await client.auth.signUp({
          email, password: signup.password,
          options: { ...options, data: { display_name: signup.fullName } },
        })
      : await client.auth.resend({ type: "signup", email, options });

    if (error) {
      switch (error.code) {
        case "user_already_exists":
        case "email_exists":
        case "user_not_found":
        case "email_already_confirmed":
          return { accepted: true };
        case "email_address_not_authorized":
          return { error: "Email confirmation is currently limited to authorized project team addresses." };
        case "over_email_send_rate_limit":
        case "over_request_rate_limit":
          return { error: "Too many requests. Wait before trying again." };
        case "weak_password":
          return { error: "Choose a stronger password and try again." };
        default:
          return { error: unavailable };
      }
    }

    // Never establish a session from sign-up. Only the confirmation handler writes it.
    if (signup && (!data.user || ("session" in data && data.session))) return { error: unavailable };
    return { accepted: true };
  } catch {
    return { error: unavailable };
  }
}

export async function POST(request: NextRequest) {
  const origin = postOrigin(request);
  const headers = { "Cache-Control": "private, no-store" };
  if (!origin) {
    return Response.json({ error: "Open JobTrack from its official address and try again." }, { status: 403, headers });
  }

  const input = await request.json().catch(() => null);
  if (input?.action === "resend") {
    const email = emailSchema.safeParse(input.email);
    if (email.success) return Response.json(await requestEmail(origin, email.data), { headers });
  } else if (input?.action === "register") {
    const parsed = registrationSchema.safeParse(input);
    if (parsed.success) return Response.json(await requestEmail(origin, parsed.data.email, parsed.data), { headers });
  }
  return Response.json({ error: "Check your name, email and password requirements." }, { status: 400, headers });
}