"use client";

import { Pipeline } from "@/features/applications/pipeline";
import { useDemo } from "@/features/workspace/demo-provider";

export default function PipelinePage() {
  const { records, move } = useDemo();
  return <Pipeline records={records} move={(item, status) => {
    const record = records.find(record => record.id === item.id);
    if (record) move(record, status);
  }} />;
}
