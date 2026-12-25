import { useRef, useState, type FormEvent } from "react";
import { Dialog } from "@/components/dialog";
import { Feedback } from "@/features/auth/feedback";
import { duplicateEmail, type Recruiter } from "./model";
import { recruiterChange, type RecruiterChange } from "./validation";

export function RecruiterEditor({ records, companies, item, notes, save, close, busy, error }: {
  records: Recruiter[];
  companies: string[];
  item?: Recruiter;
  notes: string;
  save: (change: RecruiterChange) => void;
  close: () => void;
  busy: boolean;
  error: string;
}) {
  const requestId = useRef<string | undefined>(undefined);
  const [warning, setWarning] = useState(false);
  const [validation, setValidation] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const fields = {
      name: values.get("name"), designation: values.get("designation"), email: values.get("email"),
      phone: values.get("phone"), linkedin: values.get("linkedin"), notes: values.get("notes"),
    };
    if (!item) requestId.current ??= crypto.randomUUID();
    const result = recruiterChange.safeParse(item
      ? { action: "edit", id: item.id, version: item.updatedAt, fields }
      : { action: "create", requestId: requestId.current, company: values.get("company"), fields });
    if (!result.success || result.data.action === "delete") {
      setValidation("Check the name, company, email, phone (7–15 digits) and LinkedIn profile URL.");
      return;
    }
    if (!warning && duplicateEmail(records, result.data.fields.email, item?.id)) {
      setWarning(true);
      return;
    }
    save(result.data);
  }

  return (
    <Dialog title={item ? "Edit recruiter" : "Add recruiter"} close={close}>
      <form onSubmit={submit} onChange={() => { setWarning(false); setValidation(""); }}>
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <label>Name
            <input name="name" className="field" maxLength={120} required defaultValue={item?.name} />
          </label>
          <label>Company
            <input name="company" className="field" list="recruiter-companies" maxLength={120} required
              readOnly={!!item} defaultValue={item?.company} />
            {!item && <datalist id="recruiter-companies">
              {companies.map(name => <option key={name} value={name} />)}
            </datalist>}
            <span className="text-xs text-muted">{item ? "Company is fixed for this contact." : "Select a company or enter a new name."}</span>
          </label>
          <label>Designation
            <input name="designation" className="field" maxLength={120} defaultValue={item?.designation} />
          </label>
          <label>Email
            <input name="email" className="field" type="email" maxLength={254} defaultValue={item?.email} />
          </label>
          <label>Phone
            <input name="phone" className="field" type="tel" maxLength={35} defaultValue={item?.phone} />
          </label>
          <label>LinkedIn profile
            <input name="linkedin" className="field" type="url" maxLength={2048}
              placeholder="https://www.linkedin.com/in/name" defaultValue={item?.linkedin} />
          </label>
          <label className="sm:col-span-2">Personal notes
            <textarea name="notes" className="field" maxLength={4000} rows={3} defaultValue={notes} />
          </label>
          <div className="sm:col-span-2">
            {(validation || error) && <Feedback state="error">{validation || error}</Feedback>}
            {warning && <Feedback state="info">Another recruiter has this email. Save this contact anyway?</Feedback>}
            <div className="mt-3 flex flex-wrap justify-end gap-3">
              <button className="secondary" type="button" onClick={close}>Cancel</button>
              <button className="primary">{busy ? "Saving…" : warning ? "Save anyway" : "Save recruiter"}</button>
            </div>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
