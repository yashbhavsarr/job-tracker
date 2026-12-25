export function trustedOrigin(value: string | null) {
  if (value === "http://localhost:3000" || value === "https://jobtrack-v2-one.vercel.app") {
    return value;
  }
  return null;
}
