import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/workspace";
import { NotificationCentre } from "@/features/notifications/centre";
import { readNotifications } from "@/server/notifications";

async function Content() {
  return <NotificationCentre data={await readNotifications()} />;
}

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" description="Reminders for your applications, interviews and tasks" />
      <Suspense fallback={<Skeleton className="h-48" />}><Content /></Suspense>
    </>
  );
}
