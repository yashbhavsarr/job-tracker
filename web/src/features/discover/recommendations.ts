import { matchesLocation, searchTerms, type Job } from "./model";

// A bounded, editable technical vocabulary; no identity, demographics,
// salary expectations, or inferred years of experience are used.
const vocabulary: Record<string, string[]> = {
  Salesforce: ["salesforce"], Apex: ["apex"], LWC: ["lwc", "lightning web components", "lightning web component"],
  SOQL: ["soql"], SOSL: ["sosl"], "Salesforce Flow": ["salesforce flow", "salesforce flows", "flow builder", "record-triggered flow", "screen flow", "flows"],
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
function hasTerm(text: string, term: string) {
  return new RegExp("(?:^|[^\\p{L}\\p{N}_+#.])" + escape(normalize(term)) + "(?=$|[^\\p{L}\\p{N}_+#])", "u").test(text);
}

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
  const result = Object.entries(vocabulary).filter(([name, aliases]) =>
    (name === "Go" ? aliases : [name, ...aliases]).some(term => hasTerm(body, term))).map(([name]) => name);
  for (const skill of skillList(extra)) if (!result.some(existing => normalize(existing) === normalize(skill)) && hasTerm(body, skill)) result.push(skill);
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
const roleWords = (value: string) => searchTerms(value).filter(term => !levelWords.has(term))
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

export function matchJob(job: Pick<Job, "role" | "description" | "location" | "mode">, profile: Profile) {
  const known = extractSkills(job.role + "\n" + job.description, profile.skills);
  const confirmed = new Set(profile.skills.map(normalize));
  const matched = known.filter(skill => confirmed.has(normalize(skill)));
  const unconfirmed = known.filter(skill => !confirmed.has(normalize(skill)));
  // Only score when there is a description and at least one recognized term.
  // Title-only matches are useful but not sufficient to estimate coverage.
  const score = profile.skills.length && extractSkills(job.description, profile.skills).length && known.length ? Math.round(matched.length / known.length * 100) : null;
  const signals = [
    { label: "Preferred role", active: !!profile.role, match: !!profile.role && matchesRole(job.role, profile.role) },
    { label: "Preferred location", active: !!profile.location, match: !!profile.location && !!job.location && matchesLocation(job.location, profile.location) },
    { label: "Preferred work mode", active: !!profile.mode, match: !!profile.mode && job.mode === profile.mode },
    { label: "Preferred experience", active: !!profile.experience, match: !!profile.experience && experienceOf(job.role) === profile.experience },
  ].filter(signal => signal.active && signal.match).map(signal => signal.label);
  const experience = experienceOf(job.role);
  const roleMatch = signals.includes("Preferred role");
  const relevant = (profile.role ? roleMatch : matched.length >= 2) &&
    (!profile.location || signals.includes("Preferred location")) &&
    (!profile.mode || !job.mode || signals.includes("Preferred work mode")) &&
    (!profile.experience || experience === "Unknown" || signals.includes("Preferred experience"));
  // Raw coverage is not a suitability score. A single recognized term may
  // produce 100% coverage but cannot outrank an explicitly relevant title.
  const evidence = known.length >= 2 && matched.length >= 2;
  const priority = relevant ? (evidence ? 3 : 2) : roleMatch ? 1 : 0;
  return { score, matched, unconfirmed, signals, experience, relevant, evidence, priority };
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
