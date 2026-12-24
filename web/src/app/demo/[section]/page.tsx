import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/workspace";
import { sections } from "@/features/workspace/navigation";

const upcoming = sections.filter(item => ["recruiters", "interviews", "calendar", "resume"].includes(item.slug));

export function generateStaticParams() {
  return upcoming.map(({ slug }) => ({ section: slug }));
}

export default async function UpcomingPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = upcoming.find(entry => entry.slug === section);
  if (!item) notFound();

  return (
    <>
      <PageHeader title={item.label} description="Demo workspace" />
      <EmptyState icon={item.icon} title="Coming soon" description={item.description} />
    </>
  );
}
