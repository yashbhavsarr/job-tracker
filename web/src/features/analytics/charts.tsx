"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel } from "@/components/workspace";

export default function ActivityChart({ title, description, data }: {
  title: string; description: string; data: { label: string; count: number }[];
}) {
  return (
    <Panel className="min-w-0">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted">{description}</p>
      <div className="mt-4 h-48">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={data} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 11 }} interval={data.length > 7 ? "preserveStartEnd" : 0} />
            <YAxis allowDecimals={false} width={26} tick={{ fill: "var(--muted)", fontSize: 11 }} />
            <Tooltip contentStyle={{ background: "var(--panel)", color: "var(--ink)", borderColor: "var(--line)" }}
              itemStyle={{ color: "var(--ink)" }} cursor={{ fill: "var(--line)" }} />
            <Bar dataKey="count" name="Applications" fill="#45846c" radius={[6, 6, 0, 0]} maxBarSize={40} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm text-muted">
        <summary>View counts</summary>
        <ul className="mt-2 grid grid-cols-2 gap-1">
          {data.map(item => <li key={item.label}>{item.label}: {item.count}</li>)}
        </ul>
      </details>
    </Panel>
  );
}
