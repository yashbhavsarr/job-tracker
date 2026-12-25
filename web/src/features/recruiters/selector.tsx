import { useEffect, useState } from "react";
import { loadRecruiterChoices } from "@/server/recruiter-actions";
import { eligibleContacts, type Contact } from "./model";

export function RecruiterSelector({ company, value, change }: {
  company: string; value: string; change: (id: string) => void;
}) {
  const [contacts, setContacts] = useState<Contact[] | null>();
  useEffect(() => {
    let active = true;
    loadRecruiterChoices().then(
      result => { if (active) setContacts(result); },
      () => { if (active) setContacts(null); },
    );
    return () => { active = false; };
  }, []);
  const eligible = eligibleContacts(contacts ?? [], company);
  const unavailable = value && !eligible.some(item => item.id === value);
  return (
    <label>Recruiter
      <select className="field" value={value} disabled={!contacts} onChange={event => change(event.target.value)}>
        <option value="">No recruiter</option>
        {unavailable && <option value={value}>Current recruiter</option>}
        {eligible.map(item => <option key={item.id} value={item.id}>{item.name}{item.email && " · " + item.email}</option>)}
      </select>
      <span className="text-xs text-muted">
        {contacts === undefined ? "Loading recruiters…" : !contacts ? "Could not load recruiters. Existing links are preserved."
          : unavailable ? "Choose a recruiter at this company or explicitly remove the link."
          : !eligible.length ? "Enter a company with saved recruiters." : "Only recruiters at this company are shown."}
      </span>
    </label>
  );
}
