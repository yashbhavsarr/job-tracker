"use client";

import { useState } from "react";
import { PageHeader, Panel } from "@/components/workspace";
import ThemeToggle from "@/components/theme-toggle";
import { Confirm } from "@/components/dialog";
import { useDemo } from "@/features/workspace/demo-provider";

export default function SettingsPage() {
  const { goal, setGoal, reset, records } = useDemo();
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <>
      <PageHeader title="Settings" description="Demo workspace · Preferences apply to this browser." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <h2 className="text-lg font-semibold">Profile information</h2>
          <p className="mt-3">Demo guest</p>
          <p className="text-sm text-muted">Account details and profile editing will be available with authentication.</p>
        </Panel>
        <Panel>
          <h2 className="text-lg font-semibold">Appearance</h2>
          <div className="mt-3 flex items-center justify-between gap-3 text-sm">
            <span>Switch between light and dark themes</span>
            <ThemeToggle />
          </div>
        </Panel>
        <Panel>
          <h2 className="text-lg font-semibold">Notification preferences</h2>
          <p className="mt-2 text-sm text-muted">Notifications are unavailable in the demo.</p>
          <fieldset disabled className="mt-4 grid gap-3 text-sm text-muted">
            <label><input type="checkbox" /> Interview reminders</label>
            <label><input type="checkbox" /> Follow-up emails</label>
          </fieldset>
        </Panel>
        <Panel>
          <h2 className="text-lg font-semibold">Weekly application goal</h2>
          <form key={goal} className="mt-3 flex flex-wrap items-end gap-3" onSubmit={event => {
            event.preventDefault();
            setGoal(Number(new FormData(event.currentTarget).get("goal")));
            setMessage("Weekly goal updated for this demo.");
          }}>
            <label className="text-sm">Applications per week
              <input className="field" type="number" name="goal" min={1} max={999} required defaultValue={goal}
                onChange={() => setMessage("")} />
            </label>
            <button className="primary">Save goal</button>
          </form>
        </Panel>
        <Panel className="lg:col-span-2">
          <h2 className="text-lg font-semibold">Demo data</h2>
          <p className="my-3 text-sm text-muted">{records.length} records in this session. Refreshing restores the original records and goal. Theme preference stays in this browser.</p>
          <button className="secondary" onClick={() => setConfirm(true)}>Reset demo data</button>
          <p role="status" className="mt-3 text-sm text-brand">{message}</p>
        </Panel>
      </div>
      {confirm && <Confirm title="Reset demo data?" description="Replace all demo applications with the original samples and restore the weekly goal to 10."
        close={() => setConfirm(false)} action="Reset" confirm={() => {
          reset();
          setConfirm(false);
          setMessage("Demo records and goal restored.");
        }} />}
    </>
  );
}
