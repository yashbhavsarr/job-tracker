"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Bell, BriefcaseBusiness, ChevronRight, ListChecks, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Brand } from "@/components/links";
import ThemeToggle from "@/components/theme-toggle";
import { ApplicationFiltersProvider } from "../applications/filters";
import { JobAlertBadge } from "../discover/alert-centre";
import { navigation, overview } from "./navigation";

const control = "grid size-10 place-items-center rounded-xl text-muted hover:bg-paper hover:text-ink";

function workspaceLinks(authenticated: boolean) {
  const links = navigation.map(item => ({
    ...item,
    href: authenticated ? item.href === "/demo/resume" ? "/dashboard/resumes" : item.href.replace("/demo", "/dashboard") : item.href,
    disabled: authenticated && !["Overview", "Applications", "Pipeline", "Recruiters", "Interviews", "Calendar", "Analytics", "Résumé", "Settings"].includes(item.label),
  }));
  if (authenticated) {
    links.splice(1, 0, { label: "Discover Jobs", href: "/dashboard/discover", icon: BriefcaseBusiness, disabled: false });
    links.splice(links.findIndex(item => item.label === "Calendar") + 1, 0, {
      label: "Tasks", href: "/dashboard/tasks", icon: ListChecks, disabled: false,
    });
    links.splice(links.length - 1, 0, {
      label: "Notifications", href: "/dashboard/notifications", icon: Bell, disabled: false,
    });
  }
  return links;
}

function Navigation({ authenticated, collapsed = false, onNavigate, owner }: {
  authenticated: boolean; collapsed?: boolean; onNavigate?: () => void; owner?: string;
}) {
  const path = usePathname();
  return (
    <nav aria-label="Workspace" className="space-y-1 px-3 py-4">
      {workspaceLinks(authenticated).map(({ label, href, icon: Icon, disabled }) => disabled ? (
        <span key={href} aria-disabled="true" title={label + " · Coming soon"}
          className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm text-muted opacity-60">
          <Icon size={20} className="shrink-0" />
          <span className={collapsed ? "sr-only" : ""}>{label}</span>
          <span className={collapsed ? "sr-only" : "ml-auto text-xs"}>Soon</span>
        </span>
      ) : (
        <Link
          key={href}
          href={href}
          onClick={onNavigate}
          aria-current={path === href ? "page" : undefined}
          title={collapsed ? label : undefined}
          className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted hover:bg-paper aria-[current=page]:bg-brand aria-[current=page]:text-panel"
        >
          <Icon size={20} className="shrink-0" />
          <span className={collapsed ? "sr-only" : ""}>{label}</span>
          {label === "Discover Jobs" && owner && !collapsed && <JobAlertBadge owner={owner} />}
        </Link>
      ))}
    </nav>
  );
}

function MobileNavigation({ authenticated }: { authenticated: boolean }) {
  const path = usePathname();
  const shortcuts = new Map([
    ["Overview", "Home"], ["Discover Jobs", "Discover"], ["Applications", "Jobs"],
    ["Pipeline", "Pipeline"], ["Calendar", "Calendar"],
  ]);
  return (
    <nav aria-label="Quick navigation" className="mobile-nav fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-panel md:hidden">
      {workspaceLinks(authenticated).filter(link => !link.disabled && shortcuts.has(link.label)).map(link => {
        const Icon = link.label === "Discover Jobs" ? Search : link.icon;
        return <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined}
          className="flex min-w-0 flex-1 flex-col items-center gap-1 py-2 text-[.6875rem] font-medium text-muted aria-[current=page]:font-bold aria-[current=page]:text-brand">
          <span className="grid h-7 w-11 place-items-center rounded-full"><Icon size={19} aria-hidden /></span>
          {shortcuts.get(link.label)}
        </Link>;
      })}
    </nav>
  );
}

function ProfileMenu() {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <>
      <button popoverTarget="demo-profile" aria-label="Demo profile"
        className="grid size-10 place-items-center rounded-full bg-[#173b31] text-sm font-bold text-lime">
        JD
      </button>
      <div ref={popup} id="demo-profile" popover="auto"
        className="fixed top-16 right-4 left-auto m-0 w-64 rounded-card border border-line bg-panel p-4 text-ink shadow-xl">
        <p className="font-semibold">JobTrack demo</p>
        <p className="mb-3 text-sm text-muted">Guest · Sample data only</p>
        <nav aria-label="Demo profile" onClick={() => popup.current?.hidePopover()}>
          <Link className="block rounded-lg p-2 hover:bg-paper" href="/demo/settings">Settings</Link>
          <Link className="block rounded-lg p-2 hover:bg-paper" href="/">Exit demo</Link>
        </nav>
      </div>
    </>
  );
}

function Breadcrumbs({ authenticated }: { authenticated: boolean }) {
  const path = usePathname();
  const current = workspaceLinks(authenticated).find(item => item.href === path) ?? overview;
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
      <Link href={authenticated ? "/dashboard" : "/demo"} className="hidden text-muted hover:underline sm:inline">{authenticated ? "Workspace" : "Demo"}</Link>
      <ChevronRight size={14} className="hidden text-muted sm:block" />
      <span aria-current="page" className="truncate font-medium">{current.label}</span>
    </nav>
  );
}

export function Workspace({ children, accountMenu, notifications, owner }: { children: ReactNode; accountMenu?: ReactNode; notifications?: ReactNode; owner?: string }) {
  const authenticated = !!accountMenu;
  const [collapsed, setCollapsed] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => drawer.current?.close();
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="workspace flex min-h-dvh">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 overflow-y-auto border-r border-line bg-panel md:block ${collapsed ? "w-[73px]" : "w-55"}`}>
        <div className="flex h-16 items-center overflow-hidden border-b border-line px-[18px]">
          <Brand href="/" compact={collapsed} />
        </div>
        <Navigation authenticated={authenticated} collapsed={collapsed} owner={owner} />
      </aside>
      <dialog ref={drawer} aria-label="Workspace navigation" onClick={event => {
        if (event.target === drawer.current) close();
      }} className="m-0 h-dvh max-h-none w-72 max-w-[90vw] bg-panel text-ink backdrop:bg-black/40">
        <div className="min-h-full">
          <div className="flex h-16 items-center justify-between border-b border-line px-4">
            <Brand href="/" />
            <button className={control} aria-label="Close navigation" onClick={close}><X size={20} /></button>
          </div>
          <Navigation authenticated={authenticated} onNavigate={close} owner={owner} />
        </div>
      </dialog>
      <div className="min-w-0 flex-1">
        <header className="workspace-top flex h-16 items-center gap-2 border-b border-line bg-panel px-3 sm:px-6">
          <button className={control + " md:hidden"} aria-label="Open navigation" onClick={() => drawer.current?.showModal()}>
            <Menu size={20} />
          </button>
          <button className={control + " hidden md:grid"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
            <Toggle size={20} />
          </button>
          <Breadcrumbs authenticated={authenticated} />
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
            {notifications}
            <ThemeToggle />
            {accountMenu ?? <ProfileMenu />}
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-3 sm:p-5 xl:p-7">
          <ApplicationFiltersProvider>{children}</ApplicationFiltersProvider>
        </main>
        <MobileNavigation authenticated={authenticated} />
      </div>
    </div>
  );
}
