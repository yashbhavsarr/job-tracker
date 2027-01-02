import { matchesLocation, searchTerms, type Job } from "./model";

// A bounded, editable technical vocabulary; no identity, demographics,
// salary expectations, or inferred years of experience are used.
const vocabulary: Record<string, string[]> = {
  Salesforce: ["salesforce", "sfdc"], Apex: ["apex"], LWC: ["lwc", "lightning web components", "lightning web component"],
  SOQL: ["soql"], SOSL: ["sosl"], "Salesforce Flow": ["salesforce flow", "salesforce flows", "flow builder", "record-triggered flow", "screen flow"],
  "Experience Cloud": ["experience cloud"], "Field Service": ["field service lightning", "fsl", "salesforce field service"],
  "Sales Cloud": ["sales cloud"], "Service Cloud": ["service cloud"], "Visualforce": ["visualforce"],
  "Salesforce Administration": ["salesforce administrator", "salesforce administration", "salesforce admin"],
  "Validation Rules": ["validation rules"], "Change Sets": ["change sets"], JavaScript: ["javascript", "js"],
  TypeScript: ["typescript"], React: ["react", "react.js", "reactjs"], "Next.js": ["next.js", "nextjs"],
  "Node.js": ["node.js", "nodejs"], HTML: ["html", "html5"], CSS: ["css", "css3"], Tailwind: ["tailwind", "tailwindcss"],
  Java: ["java"], Python: ["python"], "C++": ["c++"], "C#": ["c#"], ".NET": [".net", "dotnet"],
  SQL: ["sql"], MySQL: ["mysql"], PostgreSQL: ["postgresql", "postgres"], MongoDB: ["mongodb"],
  Supabase: ["supabase"], Redis: ["redis"], Git: ["git"], GitHub: ["github"], Docker: ["docker"], Kubernetes: ["kubernetes"],
  AWS: ["aws", "amazon web services"], Azure: ["azure"], GCP: ["gcp", "google cloud platform"],
  "REST APIs": ["rest api", "rest apis", "restful", "restful api"], GraphQL: ["graphql"], Postman: ["postman"],
  Linux: ["linux"], "CI/CD": ["ci/cd", "continuous integration", "continuous delivery"],
  "Unit Testing": ["unit testing", "unit tests"], Playwright: ["playwright"], Selenium: ["selenium"], Jest: ["jest"],
  "Data Analysis": ["data analysis", "data analytics"], Excel: ["excel"], "Power BI": ["power bi"], Tableau: ["tableau"],
  Figma: ["figma"], "UI/UX": ["ui/ux", "user experience", "user interface design"], Agile: ["agile"], Scrum: ["scrum"],
  SAP: ["sap"], "API Integration": ["api integration", "api integrations"], "Spring Boot": ["spring boot"],
  Angular: ["angular"], Vue: ["vue.js", "vuejs", "vue"], PHP: ["php"], Laravel: ["laravel"], Django: ["django"],
  FastAPI: ["fastapi"], Go: ["golang"], Rust: ["rust"], Kotlin: ["kotlin"], Swift: ["swift"], Flutter: ["flutter"],
};

export const maxSkills = 60;
export type Experience = "" | "Entry" | "Mid" | "Senior" | "Unknown";
export type Profile = { skills: string[]; role: string; location: string; mode: "" | "Remote" | "Hybrid" | "On-site"; experience: Experience };
export const emptyProfile: Profile = { skills: [], role: "", location: "", mode: "", experience: "" };
const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

function escape(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function termPattern(term: string) {
  return new RegExp("(?:^|[^\\p{L}\\p{N}_+#.])" + escape(normalize(term)) + "(?=$|[^\\p{L}\\p{N}_+#])", "u");
}
const vocabularyPatterns = Object.entries(vocabulary).map(([name, aliases]) =>
  [name, (name === "Go" ? aliases : [name, ...aliases]).map(termPattern)] as const);
const flowPattern = termPattern("flows");

export function canonicalSkill(value: string) {
  const term = normalize(value);
  if (!term || term.length > 48 || /[\p{Cc}\p{Cf},;]/u.test(term)) return "";
  for (const [name, aliases] of Object.entries(vocabulary)) {
    if (normalize(name) === term || aliases.includes(term)) return name;
  }
  return value.trim().normalize("NFKC");
}

export function skillList(value: unknown): string[] {
  const input = Array.isArray(value) ? value : typeof value === "string" ? value.slice(0, 4000).split(/[;,\n]/) : [];
  const output: string[] = [];
  for (const item of input.slice(0, 120)) {
    if (typeof item !== "string") continue;
    const skill = canonicalSkill(item);
    if (skill && !output.some(existing => normalize(existing) === normalize(skill))) output.push(skill);
    if (output.length >= maxSkills) break;
  }
  return output;
}

export function extractSkills(text: string, extra: string[] = []) {
  const body = normalize(text.slice(0, 60000));
  const result = vocabularyPatterns.filter(([, patterns]) =>
    patterns.some(pattern => pattern.test(body))).map(([name]) => name);
  // "flows" alone is generic; only recognize it with Salesforce technology context.
  if (!result.includes("Salesforce Flow") && flowPattern.test(body) &&
    result.some(skill => ["Salesforce", "Apex", "LWC", "SOQL"].includes(skill))) result.push("Salesforce Flow");
  for (const skill of skillList(extra)) if (!result.some(existing => normalize(existing) === normalize(skill)) && termPattern(skill).test(body)) result.push(skill);
  return result;
}

function preference(value: unknown) {
  return typeof value === "string" ? value.slice(0, 120).replace(/[\p{Cc}\p{Cf}]/gu, " ").trim() : "";
}
export function parseProfile(value: unknown): Profile {
  const data = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const mode = data.mode === "Remote" || data.mode === "Hybrid" || data.mode === "On-site" ? data.mode : "";
  const experience = data.experience === "Entry" || data.experience === "Mid" || data.experience === "Senior" || data.experience === "Unknown" ? data.experience : "";
  return { skills: skillList(data.skills), role: preference(data.role), location: preference(data.location), mode, experience };
}
export function savedProfile(raw: string) {
  try { return parseProfile(JSON.parse(raw)); } catch { return emptyProfile; }
}

export function experienceOf(role: string): Exclude<Experience, ""> {
  const title = normalize(role);
  if (/\b(senior|sr\.?|lead|principal|staff|director|manager|head|architect)\b/u.test(title)) return "Senior";
  if (/\b(junior|jr\.?|entry[- ]level|graduate|fresher|trainee|intern|internship)\b/u.test(title)) return "Entry";
  if (/\b(mid[- ]level|intermediate)\b/u.test(title)) return "Mid";
  return "Unknown";
}

const levelWords = new Set(["junior", "jr", "senior", "sr", "lead", "principal", "staff", "entry", "level", "graduate", "fresher", "trainee", "intern", "internship", "mid", "intermediate", "i", "ii", "iii"]);
const roleWords = (value: string) => searchTerms(normalize(value)
  .replace(/\bfront[- ]end\b/g, "frontend").replace(/\bback[- ]end\b/g, "backend")
  .replace(/\bfull[- ]stack\b/g, "fullstack").replace(/\bsfdc\b/g, "salesforce")
  .replace(/\bsde\b/g, "software developer"))
  .filter(term => !levelWords.has(term))
  .map(term => term === "dev" || term === "engineer" || term === "engineering" ? "developer" : term);

export function matchesRole(title: string, preferred: string) {
  const terms = roleWords(preferred);
  const actual = new Set(roleWords(title));
  if (!terms.length) return false;
  if (terms.every(term => actual.has(term))) return true;
  // A domain-specific internship/traineeship may omit the developer word.
  return terms.length > 1 && terms.includes("developer") && experienceOf(title) === "Entry" &&
    terms.filter(term => term !== "developer").every(term => actual.has(term)) &&
    [...actual].every(term => terms.includes(term));
}

// Only explicit experience labels or mandatory phrasing count. A generic
// mention of years, employer age, or preferred/nice-to-have experience does not.
export function requiredYears(description: string): number | null {
  const text = normalize(description.slice(0, 60000));
  const years = [...text.matchAll(/(?<![\d.])\b(\d{1,2})(?:\s*(?:[-–—]|to)\s*(\d{1,2})|\s*\+)?\s*(?:years?|yrs?)\b/gu)];
  const minimums: number[] = [];
  for (const match of years) {
    const min = Number(match[1]);
    const max = match[2] === undefined ? min : Number(match[2]);
    if (min > 40 || max > 40 || min > max) continue;
    const before = text.slice(Math.max(0, match.index - 75), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 100);
    const optional = /^\s*[(,–—-]?\s*(?:preferred|desirable|a plus|nice to have)\b/u.test(after) || /^(?:\s+of)?(?:\s+[\p{L}\p{N}-]+){0,6}\s+(?:preferred|desirable|a plus|nice to have)\b/u.test(after) ||
      /\b(?:preferred|desired|nice to have)\s*(?:experience)?\s*:?\s*$/u.test(before);
    if (optional) continue;
    const labelled = /\b(?:required experience|experience required|experience)\s*:\s*$/u.test(before);
    const required = /\b(?:minimum(?: of)?|at least|must have|required)\s*$/u.test(before) &&
      /^(?:\s+of)?(?:\s+[\p{L}\p{N}-]+){0,5}\s+experience\b/u.test(after);
    const suffix = /^(?:\s+of)?(?:\s+[\p{L}\p{N}-]+){0,5}\s+experience\s+(?:is\s+)?required\b/u.test(after);
    if (labelled || required || suffix) minimums.push(min);
  }
  return minimums.length ? Math.max(...minimums) : null;
}

export function experienceSignal(job: Pick<Job, "role" | "description">) {
  const title = experienceOf(job.role);
  const minimum = requiredYears(job.description);
  // Entry includes internships/freshers and minimums below two years.
  // These are conservative buckets for ranking, not a claim of eligibility.
  const byYears = minimum === null ? "Unknown" : minimum < 2 ? "Entry" : minimum < 6 ? "Mid" : "Senior";
  const order = ["Unknown", "Entry", "Mid", "Senior"];
  const level = (order.indexOf(title) >= order.indexOf(byYears) ? title : byYears) as Exclude<Experience, "">;
  return { level, title, minimum, conflicting: title !== "Unknown" && byYears !== "Unknown" && order.indexOf(byYears) > order.indexOf(title) };
}

type Criterion = { label: string; state: "match" | "different" | "unknown"; detail: string };

export function matchJob(job: Pick<Job, "role" | "description" | "location" | "mode">, profile: Profile) {
  const known = extractSkills(job.role + "\n" + job.description, profile.skills);
  const confirmed = new Set(profile.skills.map(normalize));
  const matched = known.filter(skill => confirmed.has(normalize(skill)));
  const unconfirmed = known.filter(skill => !confirmed.has(normalize(skill)));
  const descriptionSkills = extractSkills(job.description, profile.skills);
  const score = profile.skills.length && descriptionSkills.length && known.length ? Math.round(matched.length / known.length * 100) : null;
  const experienceInfo = experienceSignal(job);
  const experience = experienceInfo.level;
  const roleMatch = !!profile.role && matchesRole(job.role, profile.role);
  const locationMatch = !!profile.location && !!job.location && matchesLocation(job.location, profile.location);
  const criteria: Criterion[] = [];
  if (profile.role) criteria.push({ label: "Preferred role", state: roleMatch ? "match" : "different",
    detail: roleMatch ? "Title matches your target role" : "Title does not match your target role" });
  if (profile.location) criteria.push({ label: "Preferred location", state: locationMatch ? "match" : !job.location ? "unknown" : "different",
    detail: locationMatch ? "Listed location matches" : !job.location ? "Location not supplied; verify eligibility" : "Listed location differs; remote does not imply worldwide eligibility" });
  if (profile.mode) criteria.push({ label: "Preferred work mode", state: !job.mode ? "unknown" : job.mode === profile.mode ? "match" : "different",
    detail: job.mode ? "Listed mode: " + job.mode : "Work mode not supplied" });
  const experienceDetail = (experienceInfo.minimum !== null ? "Explicit minimum: " + experienceInfo.minimum + " " + (experienceInfo.minimum === 1 ? "year" : "years") + ". " : "") +
    (experienceInfo.title !== "Unknown" ? "Title signal: " + experienceInfo.title + "." : experienceInfo.minimum === null ? "Experience not specified." : "Title level not specified.");
  if (profile.experience) criteria.push({ label: "Preferred experience",
    state: experienceInfo.conflicting ? "different" : experience === profile.experience ? "match" : experience === "Unknown" ? "unknown" : "different",
    detail: experienceDetail });
  const signals = criteria.filter(item => item.state === "match").map(item => item.label);
  const evidence = known.length >= 2 && matched.length >= 2;
  const relevant = (profile.role ? roleMatch : evidence) &&
    (!profile.location || locationMatch) && !criteria.some(item => item.state === "different");
  const descriptionMatches = descriptionSkills.filter(skill => confirmed.has(normalize(skill))).length;
  const needsReview = relevant && (!evidence || score === null || score < 60 || descriptionMatches < 2 ||
    criteria.some(item => item.state === "unknown") || experienceInfo.conflicting);
  const tier = relevant ? (needsReview ? "review" : "strong") : "other";
  const priority = tier === "strong" ? 4 : tier === "review" ? (evidence ? 3 : 2) : roleMatch ? 1 : 0;
  return { score, matched, unconfirmed, signals, experience, relevant, evidence, priority, tier, criteria, experienceDetail };
}

// A profile search uses only the saved role/location for the optional Jooble
// request. Employer feeds are matched locally (including title aliases).
export function recommendationSearch(profile: Profile, hasBoards: boolean, joobleEnabled: boolean) {
  const ready = !!profile.role || profile.skills.length >= 2;
  return {
    boards: ready && hasBoards,
    jooble: ready && joobleEnabled && profile.role ? { keywords: profile.role, location: profile.location || "India", page: 1 } : null,
  };
}

export function rankJobs(jobs: Job[], profile: Profile, recommendedOnly: boolean, level: Experience) {
  const rows = jobs.map(job => ({ job, match: matchJob(job, profile) }));
  const eligible = rows.filter(({match}) => (!level || match.experience === level) &&
    (!recommendedOnly || match.relevant));
  return eligible.sort((a, b) => b.match.priority - a.match.priority ||
    b.match.signals.length - a.match.signals.length || b.match.matched.length - a.match.matched.length ||
    (b.match.score ?? -1) - (a.match.score ?? -1) ||
    (b.job.date ?? "").localeCompare(a.job.date ?? "") || a.job.id.localeCompare(b.job.id));
}
