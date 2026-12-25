import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { verifiedAccount } from "@/lib/supabase/session";
import { accountChange } from "@/features/account/validation";
import { authResponse, postOrigin } from "@/server/auth-request";
import { initializeAccount } from "@/server/account";
import { hasRecovery } from "@/server/recovery";

export async function POST(request: NextRequest) {
  if (!postOrigin(request)) return authResponse({ error: "Request denied." }, 403);
  try {
    const client = await createClient({ writable: true });
    const user = await verifiedAccount(client);
    if (!user || await hasRecovery(user)) return authResponse({ error: "Please log in again." }, 401);
    const parsed = accountChange.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return authResponse({ error: "Check the display name or weekly goal." }, 400);
    const input = parsed.data;
    if (input.action === "initialize") {
      await initializeAccount(client, user);
    } else {
      const result = input.action === "profile"
        ? await client.from("profiles").update({ display_name: input.name }).eq("id", user.id).select("id").single()
        : await client.from("user_settings").update({ weekly_goal: input.goal }).eq("user_id", user.id).select("id").single();
      if (result.error || !result.data) throw new Error("Save failed");
    }
    return authResponse({ accepted: true });
  } catch {
    return authResponse({ error: "Could not save your account changes. Please try again." }, 503);
  }
}
