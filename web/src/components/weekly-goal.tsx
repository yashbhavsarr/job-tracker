import Link from "next/link";
import { Panel } from "./workspace";

export function GoalProgress({ weekly, goal, settings, demo = false }: {
  weekly: number; goal: number; settings: string; demo?: boolean;
}) {
  return (
    <Panel>
      <h2 className="text-lg font-semibold">Weekly application goal</h2>
      <p className="mt-5 text-3xl font-semibold">{weekly} <span className="text-base text-muted">of {goal}</span></p>
      <progress aria-label="Weekly applications" value={Math.min(weekly, goal)} max={goal} className="goal my-4 block" />
      <p className="text-sm text-muted">
        {weekly >= goal ? "Goal reached this week." : goal - weekly + " more applications to reach " +
          (demo ? "the sample goal." : "your goal.")}
      </p>
      <Link href={settings} className="mt-4 inline-block text-sm font-medium text-brand underline">Adjust goal</Link>
    </Panel>
  );
}
