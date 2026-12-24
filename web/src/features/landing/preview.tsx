import { BriefcaseBusiness, CalendarDays, ChartNoAxesCombined, Layers } from "lucide-react";

import { sampleApplications } from "../workspace/demo-data";

const samples = sampleApplications("2026-01-15");
const applications = samples.slice(0, 3).map((item, index) => ({
  ...item,
  color: ["bg-[#e6e1ff] text-[#493695]", "bg-[#deebff] text-[#284d82]", "bg-[#d9f3d8] text-[#235837]"][index],
}));

export default function Preview() {
  return (
    <section aria-label="Product preview" id="preview" className="stage relative isolate scroll-mt-6 py-10 sm:px-6">
      <div aria-hidden className="absolute inset-x-4 top-0 -z-10 mx-auto aspect-square max-w-md rounded-full bg-lime opacity-70" />
      <div className="mx-auto max-w-xl overflow-hidden rounded-card border border-line bg-panel shadow-[0_24px_70px_-22px_#163b314d]">
        <div className="flex items-center justify-between border-b border-line px-4 py-4 sm:px-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <BriefcaseBusiness size={18} className="text-brand" /> Applications
          </h2>
          <span className="text-xs text-muted">Sample workspace</span>
        </div>
        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { label: "Applied", count: samples.filter(item => item.status === "Applied").length, Icon: Layers },
              { label: "Interviews", count: samples.filter(item => item.status === "Interview").length, Icon: CalendarDays },
              { label: "Offers", count: samples.filter(item => item.status === "Offer").length, Icon: ChartNoAxesCombined },
            ].map(({ label, count, Icon }) => (
              <div key={label} className="rounded-xl bg-paper p-2 sm:p-4">
                <Icon size={18} className="mb-3 text-brand" />
                <strong className="block text-2xl">{count}</strong>
                <span className="text-xs text-muted">{label}</span>
              </div>
            ))}
          </div>
          <h3 className="mt-6 mb-1 text-sm font-semibold">Recent applications</h3>
          <ul className="divide-y divide-line">
            {applications.map(({ company, role, status, color }) => (
              <li key={company} className="flex items-center gap-3 py-4 last:pb-0">
                <span aria-hidden className={`hidden size-10 place-items-center rounded-xl font-bold sm:grid ${color}`}>
                  {company[0]}
                </span>
                <div className="flex-1 text-sm font-semibold">
                  {role}
                  <p className="text-xs font-normal text-muted">{company}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${color}`}>{status}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
