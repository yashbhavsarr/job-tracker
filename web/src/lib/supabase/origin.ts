export function trustedOrigin(value: string | null) {
  if (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_JOBTRACK_E2E === "1" &&
    value === "http://localhost:3100") return value;
  if (value === "http://localhost:3000" || value === "https://jobtrack-v2-one.vercel.app") {
    return value;
  }
  return null;
}
