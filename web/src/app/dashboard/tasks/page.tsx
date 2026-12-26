import { Suspense } from "react";
import { Skeleton } from "@/components/workspace";
import { Feedback } from "@/features/auth/feedback";
import { TaskWorkspace } from "@/features/tasks/workspace";
import { readTaskWorkspace } from "@/server/tasks";

export default function TasksPage() {
  return <Suspense fallback={<Skeleton className="h-80" />}><TasksContent /></Suspense>;
}

async function TasksContent() {
  const data = await readTaskWorkspace();
  return data ? <TaskWorkspace {...data} /> : <Feedback state="error">Could not load tasks. Try again later.</Feedback>;
}
