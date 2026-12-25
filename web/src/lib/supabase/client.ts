import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { getSupabaseConfig, sessionCookies } from "./config";

export function createClient() {
  const { url, publishableKey } = getSupabaseConfig();
  // The SSR package reuses its browser client by default.
  return createBrowserClient<Database>(url, publishableKey, {
    cookieOptions: sessionCookies,
    auth: { detectSessionInUrl: false },
  });
}
