import Link from "next/link";
import { Panel } from "@/components/workspace";
import { ActivityChart } from "./panels";
import type { advanced, productivity } from "./insights";
import type { stageMetrics } from "./metrics";

type Insights = ReturnType<typeof advanced>;
type Score = ReturnType<typeof productivity>;
const percent = (value: number | null) => value === null ? "—" : value + "%";
const days = (value: number | null) => value === null ? "—" : value.toFixed(1) + " d";

export function Productivity({ data, compact = false }: { data: Score; compact?: boolean }) {
  const { current, goal, score } = data;
  return <Panel className={compact ? "" : "mt-5"}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Weekly productivity</h2>
      <strong className="rounded-md bg-paper px-2 py-1 text-sm text-brand">{score}/100 activity score</strong>
    </div>
    <p className="my-2 text-sm">{current.applications}{goal ? " of " + goal : ""} applications · {current.days} active days · {current.tasks} tasks completed</p>
    {goal ? <progress className="goal" aria-label="Weekly application goal" value={current.applications} max={goal} />
      : <Link href="/dashboard/settings" className="text-brand underline">Set a weekly goal</Link>}
    <details className="mt-2 text-sm">
      <summary>How your score works</summary>
      <p className="mt-2 text-muted">Monday through today. {goal ? "Up to 60 points for the share of your goal reached." : "Without a goal, the two activity factors each contribute up to 50 points."}
        {" "}Each distinct submission day and each completed task earns {goal ? 4 : 10} points, up to five of each. Employer decisions have no effect.</p>
      <p className="mt-2">Goal {data.goalPoints.toFixed(1)} · Active days {data.days * (goal ? 1 : 2.5)} · Tasks {data.tasks * (goal ? 1 : 2.5)}</p>
    </details>
    {compact ? <Link href="/dashboard/analytics" className="mt-3 inline-block text-sm text-brand underline">View insights and trends</Link>
      : <div className="mt-4 space-y-2 text-sm">
        <h3 className="font-semibold">Last eight weeks</h3>
        <p className="text-muted">Progress uses your current goal. Earlier goals may have differed.</p>
        {data.weeks.map(week => <div className="flex flex-wrap justify-between gap-1 border-t border-line pt-2" key={week.start}>
          <span>{week.start}</span>
          <span>{week.applications}{goal ? "/" + goal : ""} applications · {week.days} days · {week.tasks} tasks</span>
        </div>)}
      </div>}
  </Panel>;
}

function Breakdown({ title, rows }: { title: string; rows: Insights["company"] }) {
  return <Panel className="min-w-0">
    <h3 className="font-semibold">{title}</h3>
    {!rows.length && <p className="text-sm text-muted">No submissions.</p>}
    {rows.map(row => <div className="mt-3 border-t border-line pt-3 text-sm wrap-anywhere" key={row.name}>
      <p className="font-medium">{row.name} · {row.total} submitted</p>
      <dl className="my-2 grid grid-cols-2 gap-2 rounded-lg bg-paper p-2 sm:grid-cols-4">
        {Object.entries({ Responses: row.responded, Interviews: row.interviewed, Offers: row.offers, Rejections: row.rejected }).map(([label, count]) =>
          <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-semibold">{count}</dd></div>)}
      </dl>
      {row.total >= 5 && row.responseRate !== null && <progress className="goal" max={100} value={row.responseRate} aria-label={row.name + " response rate"} />}
      {row.total >= 5 ? <p>{percent(row.responseRate)} response · {percent(row.conversionRate)} interview to offer</p>
        : <p className="text-muted">Fewer than five submissions. Rates withheld.</p>}
    </div>)}
  </Panel>;
}

export function Advanced({ data, metrics, comparison }: {
  data: Insights; metrics: ReturnType<typeof stageMetrics> & { total: number }; comparison: boolean;
}) {
  const { prior, firstResponse } = data;
  return <div className="mt-5 space-y-5">
    <Panel>
      <h2 className="text-lg font-semibold">Smart insights</h2>
      <p className="text-sm text-muted">Comparisons require at least five submissions per group. Outcomes vary by role and timing.</p>
      {data.insights.length ? <ul className="mt-3 space-y-3">{data.insights.map(item => (
        <li key={item.text} className="text-sm wrap-anywhere"><Link href={item.href} className="text-brand underline">{item.text}</Link></li>
      ))}</ul> : <p className="mt-2 text-sm">No clear patterns yet. Track more applications and record each status change.</p>}
    </Panel>
    {comparison && <Panel>
      <h2 className="font-semibold">Previous period</h2>
      {prior ? <div className="text-sm">
        <p className="text-muted">{prior.start} to {prior.end} compared with the selected period. Recent submissions have had less time to progress.</p>
        <table className="mt-3 w-full text-right">
          <thead><tr><th className="text-left">Metric</th><th>Previous</th><th>Selected</th></tr></thead>
          <tbody className="divide-y divide-line">
            {[
              ["Applications", prior.total, metrics.total],
              ["Response rate", percent(prior.responseRate), percent(metrics.responseRate)],
              ["Interviews", prior.interviewed, metrics.interviewed],
              ["Offers", prior.offers, metrics.offers],
            ].map(([name, before, current]) => <tr key={name}><th scope="row" className="py-2 text-left">{name}</th><td>{before}</td><td className="font-semibold text-brand">{current}</td></tr>)}
          </tbody>
        </table>
      </div> : <p className="text-sm text-muted">At least five submissions in each period are needed for comparison.</p>}
    </Panel>}
    <Panel>
      <h2 className="font-semibold">Time to first response</h2>
      <p className="text-sm text-muted">Calendar days from submission to the first recorded Screening, Interview, Offer or Rejection. Missing or earlier responses are excluded.</p>
      <p className="my-3 text-sm">Average {days(firstResponse.average)} · Median {days(firstResponse.median)} · {firstResponse.count} measured</p>
      <h3 className="font-semibold">Time in each stage</h3>
      <p className="text-sm text-muted">Elapsed days between consecutive recorded transitions. Open stages are excluded. Repeat visits count separately.</p>
      <div className="mt-3 grid grid-cols-4 gap-2 text-xs sm:text-sm">
        <strong>Stage</strong><strong>Visits</strong><strong>Average</strong><strong>Median</strong>
        {data.stages.map(row => <div className="contents" key={row.status}>
          <span>{row.status}</span><span>{row.count}</span><span>{days(row.average)}</span><span>{days(row.median)}</span>
        </div>)}
      </div>
    </Panel>
    <p className="text-sm text-muted">Breakdowns count each submission once per milestone. Response rates use all submissions. Interview-to-offer rates use interviewed applications and require a later recorded offer.</p>
    <div className="grid gap-5 lg:grid-cols-2">
      <ActivityChart title="Weekly submissions" description="Monday start dates. Edge weeks may be partial." data={data.weeks} />
      <ActivityChart title="Monthly submissions" description="Calendar months within your selected period." data={data.months} />
      <Breakdown title="Company" rows={data.company} />
      <Breakdown title="Application source" rows={data.source} />
      <Breakdown title="Work mode" rows={data.mode} />
      <Breakdown title="Résumé versions · Current links" rows={data.resume} />
    </div>
  </div>;
}
