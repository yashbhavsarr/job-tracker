export const sessionCookies = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
} as const;

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL. Set the Supabase project URL.");
  }
  if (!publishableKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Set the project's publishable key.");
  }

  const project = URL.parse(url);
  const localTest = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_JOBTRACK_E2E === "1"
    && url === "http://127.0.0.1:54321";
  if (!project || (!localTest && project.protocol !== "https:") || project.username || project.password ||
      project.pathname !== "/" || project.search || project.hash) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be an HTTPS project origin.");
  }
  if (!publishableKey.startsWith("sb_publishable_")) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.");
  }

  return { url: project.origin, publishableKey };
}
