"use client";

import { GoalProgress } from "@/components/weekly-goal";
import { useDemo } from "../workspace/demo-provider";
import { StatusDistribution } from "./panels";

export { ActivityChart } from "./panels";

export function Distribution() {
  const { metrics, records } = useDemo();
  return <StatusDistribution counts={metrics.counts} total={records.length}
    description={"All " + records.length + " records, including saved roles"} />;
}

export function WeeklyGoal() {
  const { metrics: { weekly }, goal } = useDemo();
  return <GoalProgress demo weekly={weekly} goal={goal} settings="/demo/settings" />;
}
