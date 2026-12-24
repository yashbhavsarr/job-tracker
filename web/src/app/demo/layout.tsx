import { DemoProvider } from "@/features/workspace/demo-provider";
import type { Metadata } from "next";
import { Workspace } from "@/features/workspace/workspace";

export const metadata: Metadata = { title: "Demo workspace | JobTrack" };

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <Workspace><DemoProvider>{children}</DemoProvider></Workspace>;
}
