"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { searchWorkspace } from "@/server/search";

const commands = [
  ["Overview", ""], ["Discover Jobs", "/discover"], ["Applications", "/applications"], ["Pipeline", "/pipeline"],
  ["Recruiters", "/recruiters"], ["Interviews", "/interviews"], ["Calendar", "/calendar"],
  ["Tasks", "/tasks"], ["Analytics", "/analytics"], ["Résumés", "/resumes"],
  ["Notifications", "/notifications"], ["Settings", "/settings"],
  ["Add application", "/applications?add=1"], ["Quick import", "/applications?capture=1"], ["Add task", "/tasks?add=1"],
  ["Add recruiter", "/recruiters?add=1"], ["Schedule interview", "/calendar?add=1"],
].map(([label, href]) => ({ group: href.includes("?") ? "Create" : "Navigation", label, href: "/dashboard" + href }));

const subscribe = () => () => {};

export function WorkspaceSearch() {
  const [open, setOpen] = useState(false);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const trigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      trigger.current?.focus();
      setOpen(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  return <>
    <button ref={trigger} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-paper"
      aria-label="Search workspace" aria-keyshortcuts="Control+k Meta+k" aria-haspopup="dialog"
      disabled={!ready} aria-expanded={open}
      title="Search workspace (Ctrl or ⌘ K)" onClick={() => setOpen(true)}>
      <Search size={20} aria-hidden />
    </button>
    {open && <Dialog title="Search workspace" close={() => setOpen(false)}>
      <Palette close={() => setOpen(false)} />
    </Dialog>}
  </>;
}

function Palette({ close }: { close: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof searchWorkspace>> | undefined>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const term = query.trim().toLowerCase();
  const options = [...(result ?? []), ...commands.filter(item => item.label.toLowerCase().includes(term))];
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const timer = window.setTimeout(() => {
      searchWorkspace(term).then(rows => { if (live) setResult(rows); }, () => { if (live) setResult(null); });
    }, 250);
    return () => { live = false; window.clearTimeout(timer); };
  }, [term]);
  useEffect(() => {
    document.getElementById("command-" + active)?.scrollIntoView({ block: "nearest" });
  }, [active, result]);
  function go(href: string) {
    // Release the native modal and restore focus before the destination opens its own dialog.
    flushSync(close);
    router.push(href);
  }
  return <div onKeyDown={event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (options.length) setActive((active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
      input.current?.focus();
    }
    if (event.key === "Enter" && event.target === input.current && options[active]) {
      event.preventDefault();
      go(options[active].href);
    }
  }}>
    <input ref={input} className="field" type="search" aria-label="Search records and commands" maxLength={80}
      placeholder="Search by name, role, round or task" value={query}
      onChange={event => {
        const value = event.target.value;
        setActive(0);
        if (value.trim().toLowerCase() !== term) setResult(value.trim().length < 2 ? [] : undefined);
        setQuery(value);
      }} />
    {term.length >= 2 && result === undefined && <p role="status">Searching…</p>}
    {result === null && <p role="alert">Could not search records. Try again.</p>}
    {result && !options.length && <p role="status">{term.length < 2 ? "Enter at least two characters to search records." : "No matches."}</p>}
    <div className="mt-3 max-h-[50dvh] overflow-y-auto text-sm">
      {options.map((item, index) => <div key={item.href}>
        {options[index - 1]?.group !== item.group && <h3 className="my-2 font-semibold text-muted">{item.group}</h3>}
        <button id={"command-" + index} className={"block w-full rounded-xl p-3 text-left wrap-anywhere " +
          (index === active ? "bg-lime text-[#173b31]" : "hover:bg-paper")}
          onFocus={() => setActive(index)} onClick={() => go(item.href)}>{item.label}</button>
      </div>)}
    </div>
  </div>;
}
