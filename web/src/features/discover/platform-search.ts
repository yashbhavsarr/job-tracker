// Navigation shortcuts only: never fetch these pages or send private profile data.
export type PlatformSearch = { name: "LinkedIn" | "Google Jobs" | "Indeed" | "Naukri"; url: string };

function clean(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ");
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
}

function searchUrl(base: string, params: Record<string, string>) {
  const url = new URL(base);
  url.search = new URLSearchParams(params).toString();
  return url.href;
}

export function platformSearches(keyword: string, location: string): PlatformSearch[] {
  if (keyword.length > 120 || location.length > 120 || /[\p{Cc}]/u.test(keyword + location)) return [];
  const role = clean(keyword);
  if (!role) return [];
  const place = clean(location) || "India";
  // Naukri's readable path uses a city and keyword slug; preserve the original
  // search terms in k/l as well. The provider may normalize them differently.
  const roleSlug = slug(role);
  const city = slug(place.split(",")[0]);
  const naukriPath = (roleSlug ? roleSlug + "-" : "") + "jobs" +
    (city && city !== "india" ? "-in-" + city : "");
  return [
    { name: "LinkedIn", url: searchUrl("https://www.linkedin.com/jobs/search/", { keywords: role, location: place }) },
    { name: "Google Jobs", url: searchUrl("https://www.google.com/search", { q: role + " jobs in " + place, ibp: "htl;jobs" }) },
    { name: "Indeed", url: searchUrl("https://in.indeed.com/jobs", { q: role, l: place }) },
    { name: "Naukri", url: searchUrl("https://www.naukri.com/" + naukriPath, { k: role, l: place }) },
  ];
}
