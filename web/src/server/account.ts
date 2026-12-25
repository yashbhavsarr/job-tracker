import "server-only";

import { cache } from "react";
import { requireAccountContext } from "./auth";
import { verifiedAccount, type SessionClient } from "@/lib/supabase/session";
import { displayName } from "@/features/account/validation";

type User = NonNullable<Awaited<ReturnType<typeof verifiedAccount>>>;

export async function initializeAccount(client: SessionClient, user: User) {
  const name = displayName.safeParse(user.name);
  const profile = await client.from("profiles")
    .upsert({ id: user.id, display_name: name.success ? name.data : "JobTrack user" },
      { onConflict: "id", ignoreDuplicates: true }).select("id");
  if (profile.error) throw new Error("Profile setup failed");
  const settings = await client.from("user_settings")
    .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  if (settings.error) throw new Error("Preferences setup failed");
  return profile.data.length === 1;
}

export async function finishSignIn(client: SessionClient, user: User, next: string) {
  try {
    const created = await initializeAccount(client, user);
    return created && next === "/dashboard" ? "/dashboard?welcome=1" : next;
  } catch {
    // Keep the verified session. The dashboard offers a safe retry.
    return "/dashboard";
  }
}

export const readAccount = cache(async () => {
  const { user, client } = await requireAccountContext();
  const [profile, settings] = await Promise.all([
    client.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    client.from("user_settings").select("weekly_goal").eq("user_id", user.id).maybeSingle(),
  ]);
  const name = displayName.safeParse(profile.data?.display_name);
  return {
    name: name.success ? name.data : user.email,
    email: user.email,
    provider: user.provider,
    goal: settings.data?.weekly_goal,
    incomplete: !profile.data || !settings.data,
    failed: !!(profile.error || settings.error),
  };
});
