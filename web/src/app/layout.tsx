import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JobTrack | Job application tracker",
  description: "See how JobTrack organizes applications, interviews and offers in one place.",
};

const themeScript = `
  let theme;
  try { theme = localStorage.getItem("jobtrack-theme"); } catch {}
  document.documentElement.dataset.theme = theme ??
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
