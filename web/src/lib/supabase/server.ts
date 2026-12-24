import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { getSupabaseConfig } from "./config";

export async function createClient() {
  const { url, publishableKey } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(changes) {
        // Only Route Handlers and Server Actions can write response cookies.
        for (const { name, value, options } of changes) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}
