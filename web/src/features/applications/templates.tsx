import { useEffect, useState, useTransition } from "react";
import { Confirm, Dialog } from "@/components/dialog";
import { Feedback } from "@/features/auth/feedback";
import { modes, sources, type ApplicationFields } from "@/types/application";
import { loadTemplates, saveTemplate, type Template } from "@/server/template-actions";

export function Templates({ apply }: { apply: (fields: Partial<ApplicationFields>) => void }) {
  const [rows, setRows] = useState<Template[] | null>();
  const [selected, select] = useState("");
  const [action, setAction] = useState<"edit" | "create" | "delete" | "apply">();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const item = rows?.find(row => row.id === selected);
  const current = action === "edit" ? item : undefined;
  useEffect(() => {
    let active = true;
    loadTemplates().then(data => { if (active) setRows(data); }, () => { if (active) setRows(null); });
    return () => { active = false; };
  }, []);
  function close() {
    setAction(undefined);
    setError("");
  }
  function save(form?: FormData) {
    if (busy) return;
    setError("");
    start(async () => {
      try {
        const identity = { id: item?.id ?? "", version: item?.updated_at ?? "" };
        const fields = {
          name: String(form?.get("name")), company: String(form?.get("company")), role: String(form?.get("role")),
          salaryMin: String(form?.get("salaryMin")), salaryMax: String(form?.get("salaryMax")),
          location: String(form?.get("location")), description: String(form?.get("description")),
          mode: modes.find(mode => mode === form?.get("mode")) ?? "Remote", source: sources.find(source => source === form?.get("source")) ?? "" as const,
        };
        const result = await saveTemplate(action === "delete" ? { action, ...identity }
          : action === "edit" ? { action, ...identity, fields } : { action: "create", fields });
        if (result) return setError(result);
        const updated = await loadTemplates();
        setRows(updated);
        select("");
        close();
      } catch { setError("Could not confirm changes. Reopen the editor to retry."); }
    });
  }
  if (!rows) return <Feedback state={rows === null ? "error" : "loading"}>
    {rows === null ? "Could not load templates." : "Loading templates…"}
  </Feedback>;
  return (
    <div className="space-y-2 sm:col-span-2">
      <label>Application template
        <select className="field" value={selected} onChange={event => select(event.target.value)}>
          <option value="">Choose a template</option>
          {rows.map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-3 text-brand">
        <button type="button" className="underline" onClick={() => setAction("create")}>New template</button>
        {item && <>
          <button type="button" className="underline" onClick={() => setAction("apply")}>Apply template</button>
          <button type="button" className="underline" onClick={() => setAction("edit")}>Edit template</button>
          <button type="button" className="underline" onClick={() => setAction("delete")}>Delete template</button>
        </>}
      </div>
      {action === "apply" && item && <Confirm title="Apply template?" action="Apply" close={close}
        description="Replace company, role, location, work mode, source, salary (INR) and description in this draft. Check any selected recruiter before saving."
        confirm={() => {
          apply({ salaryMin: String(item.salary_min_inr ?? ""), salaryMax: String(item.salary_max_inr ?? ""),
            company: item.company, role: item.role, location: item.location, description: item.description,
            mode: modes.find(mode => mode === item.work_mode), source: sources.find(source => source === item.source) ?? "" });
          close();
        }} />}
      {action === "delete" && item && <Confirm title="Delete template?" action="Delete" close={close}
        description={item.name + " will be removed. Existing applications keep their details."}
        busy={busy} error={error} confirm={() => save()} />}
      {(action === "create" || action === "edit") && <Dialog title={current ? "Edit template" : "New template"} close={close}>
        <form onSubmit={event => { event.preventDefault(); event.stopPropagation(); save(new FormData(event.currentTarget)); }}>
          <fieldset className="grid gap-3 text-sm" disabled={busy}>
            <label>Template name<input name="name" className="field" required maxLength={80} defaultValue={current?.name} /></label>
            <label>Company<input name="company" className="field" required maxLength={120} defaultValue={current?.company} /></label>
            <label>Job role<input name="role" className="field" required maxLength={120} defaultValue={current?.role} /></label>
            <label>Location<input name="location" className="field" maxLength={120} defaultValue={current?.location} /></label>
            <label>Work mode<select name="mode" className="field" defaultValue={current?.work_mode}>
              {modes.map(mode => <option key={mode}>{mode}</option>)}
            </select></label>
            <label>Source<select name="source" className="field" defaultValue={current?.source ?? ""}>
              <option value="">Unknown</option>{sources.map(source => <option key={source}>{source}</option>)}
            </select></label>
            <label>Minimum salary (₹)<input className="field" name="salaryMin" type="number" min="0" step="0.01" defaultValue={current?.salary_min_inr ?? ""} /></label>
            <label>Maximum salary (₹)<input className="field" name="salaryMax" type="number" min="0" step="0.01" defaultValue={current?.salary_max_inr ?? ""} /></label>
            <label>Job description<textarea name="description" className="field" maxLength={4000} defaultValue={current?.description} /></label>
            {error && <Feedback state="error">{error}</Feedback>}
            <button className="primary">Save template</button>
          </fieldset>
        </form>
      </Dialog>}
    </div>
  );
}
