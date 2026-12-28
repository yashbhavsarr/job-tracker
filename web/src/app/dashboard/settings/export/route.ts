import { getAccountContext } from "@/server/auth";
import { hasRecovery } from "@/server/recovery";
import { readPages } from "@/server/read-pages";
import { csv, safeUrl, formats } from "@/features/account/export";

const columns = {
  applications: "id,company_id,recruiter_id,resume_id,role,location,source,work_mode,status,saved_on,applied_on,posting_url,description,notes,salary_min_usd,salary_max_usd,salary_min_inr,salary_max_inr,created_at,updated_at",
  recruiters: "id,company_id,name,designation,email,phone,linkedin_url,notes,created_at,updated_at",
  interviews: "id,application_id,round_name,scheduled_on,scheduled_at,outcome,completed_at,meeting_url,location,notes,created_at,updated_at",
  tasks: "id,application_id,title,description,category,priority,due_on,due_at,completed_at,created_at,updated_at",
  resumes: "id,name,version,size_bytes,uploaded_at,is_default,created_at,updated_at",
  companies: "id,name,location,created_at,updated_at",
  application_status_history: "id,application_id,event_no,previous_status,new_status,changed_at",
  application_templates: "id,name,company,role,location,work_mode,source,description,salary_min_inr,salary_max_inr,created_at,updated_at",
  reminder_state: "occurrence_key,is_read,dismissed,snoozed_until",
  user_settings: "weekly_goal,reminder_categories,follow_up_days,stale_days,created_at,updated_at",
  profiles: "id,display_name,created_at,updated_at",
};

export async function GET(request: Request) {
  const account = await getAccountContext();
  if (!account || await hasRecovery(account.user)) return new Response("Sign in again.", { status: 401 });
  const kind = new URL(request.url).searchParams.get("kind") ?? "";
  const full = kind === "workspace";
  if (!full && !Object.hasOwn(formats, kind)) return new Response("Unknown export.", { status: 400 });
  const names = full ? Object.keys(columns) as (keyof typeof columns)[] : [kind as keyof typeof formats];
  const result: Record<string, Record<string, unknown>[]> = {};
  for (const name of names) {
    const query = account.client.from(name).select(columns[name], { count: "exact" })
      .filter(name === "profiles" ? "id" : "user_id", "eq", account.user.id)
      .order(name === "reminder_state" ? "occurrence_key" : name === "user_settings" ? "user_id" : "id");
    const rows = await readPages(query);
    if (!rows) return new Response("Could not finish export. Try again.", { status: 503 });
    result[name] = rows.map(row => {
      const record = row as unknown as Record<string, unknown>;
      for (const key of ["posting_url", "linkedin_url", "meeting_url"]) {
        if (key in record) record[key] = safeUrl(record[key] as string | null);
      }
      return record;
    });
  }
  const body = full ? JSON.stringify(result) : csv(columns[kind as keyof typeof formats], result[kind]);
  return new Response(body, { headers: {
    "Content-Type": (full ? "application/json" : "text/csv") + "; charset=utf-8",
    "Content-Disposition": 'attachment; filename="jobtrack-' + kind + (full ? ".json" : ".csv") + '"',
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
