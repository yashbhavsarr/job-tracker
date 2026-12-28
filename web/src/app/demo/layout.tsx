import { cacheLife } from "next/cache";
import { DemoProvider } from "@/features/workspace/demo-provider";
import type { Metadata } from "next";
import { Workspace } from "@/features/workspace/workspace";

export const metadata: Metadata = { title: "Demo workspace | JobTrack" };

async function sampleDay() {
  "use cache";
  cacheLife("hours");
  return new Date().toISOString().slice(0, 10);
}

export default async function DemoLayout({ children }: { children: React.ReactNode }) {
  return <Workspace><DemoProvider initialDay={await sampleDay()}>{children}</DemoProvider></Workspace>;
}
