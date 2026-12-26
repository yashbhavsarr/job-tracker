"use client";

import { useState, useTransition } from "react";
import { Panel } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { savePreferences } from "@/server/notification-actions";
import { categories, defaults, labels, type Preferences } from "./engine";

export function ReminderSettings({ saved }: { saved: Preferences | null }) {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, start] = useTransition();
  if (!saved) return <Feedback state="error">Could not load reminder preferences.</Feedback>;

  function save(values: Preferences) {
    setError("");
    setSuccess(false);
    start(async () => {
      try {
        const result = await savePreferences(values);
        setError(result ?? "");
        setSuccess(!result);
        if (!result) setRevision(value => value + 1);
      } catch {
        setError("Could not save preferences. Try again.");
      }
    });
  }

  return (
    <Panel className="mt-5">
      <h2 className="mb-4 text-lg font-semibold">Smart reminders</h2>
      <form key={JSON.stringify(saved) + revision} onChange={() => setSuccess(false)} onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        save({
          enabled: categories.filter(category => values.has(category)),
          followUpDays: Number(values.get("followUpDays")), staleDays: Number(values.get("staleDays")),
        });
      }}>
        <fieldset disabled={busy} className="grid gap-4 text-sm md:grid-cols-2">
          <fieldset>
            <legend className="font-medium">Notification categories</legend>
            {categories.map(category => (
              <label key={category} className="flex min-h-10 items-center gap-3">
                <input type="checkbox" className="size-4 accent-[#227354]" name={category}
                  defaultChecked={saved.enabled.includes(category)} />
                {labels[category]}
              </label>
            ))}
          </fieldset>
          <div className="space-y-4">
            <label className="block">Follow-up after (1–30 days)
              <input name="followUpDays" type="number" className="field" min={1} max={30} required defaultValue={saved.followUpDays} />
            </label>
            <label className="block">Stale after (1–90 days)
              <input name="staleDays" type="number" className="field" min={1} max={90} required defaultValue={saved.staleDays} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <button className="primary">{busy ? "Saving…" : "Save reminders"}</button>
            <button className="secondary" type="button" onClick={() => save(defaults)}>Restore defaults</button>
          </div>
        </fieldset>
      </form>
      {success && <Feedback state="success">Reminder preferences saved.</Feedback>}
      {error && <Feedback state="error">{error}</Feedback>}
    </Panel>
  );
}
