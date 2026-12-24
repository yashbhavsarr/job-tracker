import { Skeleton } from "@/components/workspace";

export default function Loading() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Loading workspace</span>
      <Skeleton className="h-14 w-48" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map(key => <Skeleton key={key} className="h-32" />)}
      </div>
      <Skeleton className="h-72" />
      <Skeleton className="h-56" />
    </div>
  );
}
