"use client";

export default function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = theme;
    try {
      localStorage.setItem("jobtrack-theme", theme);
    } catch {
      // The current page still switches when storage is unavailable.
    }
  }

  return (
    <button aria-label="Toggle dark mode" onClick={toggle}
      className="grid size-10 place-items-center rounded-full border border-line hover:bg-panel">
      <span aria-hidden className="theme-icon text-xl" />
    </button>
  );
}
