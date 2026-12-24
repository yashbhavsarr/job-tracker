import {
  BriefcaseBusiness, CalendarDays, ChartColumn, ContactRound, FileText,
  Kanban, LayoutDashboard, Settings, Video,
} from "lucide-react";

export const overview = { label: "Overview", href: "/demo", icon: LayoutDashboard };

export const sections = [
  { slug: "applications", label: "Applications", icon: BriefcaseBusiness, description: "Track roles, companies and application dates." },
  { slug: "pipeline", label: "Pipeline", icon: Kanban, description: "Organize applications by hiring stage." },
  { slug: "recruiters", label: "Recruiters", icon: ContactRound, description: "Keep recruiter contacts and conversation notes together." },
  { slug: "interviews", label: "Interviews", icon: Video, description: "Track interview rounds and preparation notes." },
  { slug: "calendar", label: "Calendar", icon: CalendarDays, description: "See interviews and follow-ups by date." },
  { slug: "analytics", label: "Analytics", icon: ChartColumn, description: "Compare application activity and interview rates over time." },
  { slug: "resume", label: "Résumé", icon: FileText, description: "Organize résumé versions for different roles." },
  { slug: "settings", label: "Settings", icon: Settings, description: "Manage workspace preferences. Theme switching is already available in the top bar." },
];

export const navigation = [
  overview,
  ...sections.map(section => ({ ...section, href: "/demo/" + section.slug })),
];
