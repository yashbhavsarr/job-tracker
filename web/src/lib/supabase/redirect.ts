// Only known destinations are valid. Never forward a request's query or fragment.
export function safeReturnPath(value: string | null) {
  return value === "/demo" ? "/demo" : "/dashboard";
}

export function loginPath(destination: string) {
  return "/login?" + new URLSearchParams({ next: safeReturnPath(destination) });
}

export function signedInPath(value: string | undefined) {
  return value === "/dashboard?welcome=1" ? value : safeReturnPath(value ?? null);
}
