import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/dialog";
import { modes, statuses, type Application, type ApplicationFields } from "@/types/application";
import { blankApplication } from "../workspace/demo-data";
import { useDemo } from "../workspace/demo-provider";

export function Editor({ item, close }: { item?: Application; close: () => void }) {
  const { today, save } = useDemo();
  const [data, setData] = useState<ApplicationFields>(item ?? blankApplication(today));
  const [error, setError] = useState("");

  function change(key: keyof ApplicationFields, value: string) {
    setData(current => ({ ...current, [key]: value }));
    setError("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!data.company.trim() || !data.role.trim()) return setError("Enter a company and job role.");
    if (data.salaryMin && data.salaryMax && Number(data.salaryMin) > Number(data.salaryMax)) {
      return setError("Maximum salary must be at least the minimum salary.");
    }
    if (data.url && !/^https?:\/\//i.test(data.url)) return setError("Use an HTTP or HTTPS posting URL.");
    save({ ...data, company: data.company.trim(), role: data.role.trim(), location: data.location.trim() }, item?.id);
    close();
  }

  function input(key: keyof ApplicationFields, label: string, type = "text", required = false) {
    return (
      <label>{label}
        <input className="field" type={type} required={required} maxLength={key === "url" ? 2048 : 120}
          min={type === "number" ? 0 : undefined} max={key === "date" ? today : undefined}
          value={data[key]} onChange={event => change(key, event.target.value)} />
      </label>
    );
  }

  return (
    <Dialog title={item ? "Edit application" : "Add application"} close={close}>
      <form onSubmit={submit} className="grid gap-4 text-sm sm:grid-cols-2">
        {input("company", "Company *", "text", true)}
        {input("role", "Job role *", "text", true)}
        {input("location", "Location")}
        <label>Work mode
          <select className="field" value={data.mode} onChange={event => change("mode", event.target.value)}>
            {modes.map(mode => <option key={mode}>{mode}</option>)}
          </select>
        </label>
        <label>Status
          <select className="field" value={data.status} onChange={event => change("status", event.target.value)}>
            {statuses.map(status => <option key={status}>{status}</option>)}
          </select>
        </label>
        {input("date", data.status === "Saved" ? "Saved date *" : "Application date *", "date", true)}
        {input("salaryMin", "Minimum salary (USD)", "number")}
        {input("salaryMax", "Maximum salary (USD)", "number")}
        {input("followUp", "Follow-up date", "date")}
        {input("interviewDate", "Interview date", "date")}
        <div className="sm:col-span-2">{input("url", "Posting URL", "url")}</div>
        {(["description", "notes"] as const).map(key => (
          <label key={key} className="sm:col-span-2">{key === "description" ? "Job description" : "Notes"}
            <textarea className="field" rows={3} maxLength={4000} value={data[key]} onChange={event => change(key, event.target.value)} />
          </label>
        ))}
        <div className="sm:col-span-2">
          {error && <p role="alert" className="mb-3 font-medium text-ink">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" className="secondary" onClick={close}>Cancel</button>
            <button className="primary">Save application</button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
