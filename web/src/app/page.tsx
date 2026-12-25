import Link from "next/link";
import { Suspense } from "react";
import { getAuthenticatedUser } from "@/server/auth";
import { AccountMenu } from "@/features/auth/account-menu";
import { ArrowUp, ChartColumn, ListChecks, Milestone, Plus } from "lucide-react";
import { ActionLink, Brand } from "@/components/links";
import ThemeToggle from "@/components/theme-toggle";
import Preview from "@/features/landing/preview";

const features = [
  { Icon: ListChecks, title: "Keep roles together", text: "Record the company, position and application date so you can find the right role when a recruiter calls." },
  { Icon: Milestone, title: "Follow each application", text: "Move a role from applied to interview or offer as you hear back. Keep closed applications in your history." },
  { Icon: ChartColumn, title: "Review your progress", text: "Compare applications, interviews and offers to see how often your applications lead to conversations." },
];

const questions = [
  ["What can I track?", "Each entry covers a company, role, application date and current stage. You can keep separate entries for different roles at the same company."],
  ["How do I handle a rejection?", "Mark the application as rejected to distinguish it from roles where you are still waiting for a reply."],
  ["Can I add my applications now?", "JobTrack 2.0 is in development. This preview uses sample data. You can register now. Personal application tracking is coming soon."],
];

async function AccountLinks() {
  const user = await getAuthenticatedUser();
  return user ? (
    <>
      <Link href="/dashboard" className="primary text-sm">Open dashboard</Link>
      <AccountMenu label={user.label} />
    </>
  ) : (
    <>
      <Link href="/login" className="rounded-full px-2 py-2 text-sm font-semibold hover:bg-panel hover:text-brand">Log in</Link>
      <Link href="/register" className="rounded-full bg-lime px-3 py-2 text-sm font-semibold text-[#173b31] hover:bg-[#b5df70] sm:px-4">Get started</Link>
    </>
  );
}

async function MainAction() {
  return await getAuthenticatedUser()
    ? <ActionLink href="/dashboard">Open dashboard</ActionLink>
    : <ActionLink href="/register">Get started free</ActionLink>;
}

function Header() {
  return (
    <header id="top" className="border-b border-line">
      <nav aria-label="Main" className="shell grid grid-cols-[1fr_auto] items-center gap-y-4 py-5 sm:flex sm:flex-wrap sm:justify-between">
        <Brand />
        <div className="order-last col-span-2 flex w-full justify-center gap-7 text-sm font-medium md:order-none md:w-auto">
          <a className="hover:text-brand" href="#preview">Preview</a>
          <a className="hover:text-brand" href="#features">Features</a>
          <a className="hover:text-brand" href="#faq">FAQ</a>
        </div>
        <div className="col-span-2 flex items-center justify-center gap-3 sm:ml-auto md:ml-0">
          <Suspense fallback={<span className="h-10 w-40" />}><AccountLinks /></Suspense>
        </div>
        <div className="col-start-2 row-start-1 sm:ml-3">
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}

function Features() {
  return (
    <section id="features" className="border-y border-line bg-panel py-section">
      <div className="shell">
        <h2 className="heading max-w-xl">Your search, from application to offer.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {features.map(({ Icon, title, text }) => (
            <article key={title} className="rounded-card border border-line bg-paper p-7">
              <Icon className="mb-7 text-brand" size={30} />
              <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FAQ() {
  return (
    <section id="faq" className="shell grid gap-8 py-section md:grid-cols-[1fr_2fr]">
      <h2 className="heading">FAQs</h2>
      <div className="divide-y divide-line border-y border-line">
        {questions.map(([question, answer]) => (
          <details key={question} className="group">
            <summary className="flex items-center justify-between gap-4 py-5 font-semibold">
              {question}
              <Plus className="shrink-0 text-brand group-open:rotate-45" size={20} />
            </summary>
            <p className="pb-6 leading-relaxed text-muted">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <section className="shell grid items-center gap-8 py-14 lg:grid-cols-2 lg:py-section">
          <div>
            <p className="eyebrow">Job application tracker</p>
            <h1 className="mt-5 text-[clamp(2.75rem,6vw,5.5rem)] leading-[1.04] font-semibold tracking-[-.055em]">
              Make your next<br /> move <em className="font-serif font-normal text-brand">count.</em>
            </h1>
            <p className="mt-6 mb-8 max-w-md text-lg leading-relaxed text-muted">
              See where you applied, which companies invited you to interview, and where you have an offer.
            </p>
            <div className="flex flex-wrap gap-3">
              <Suspense fallback={<span className="h-14 w-48" />}><MainAction /></Suspense>
              <Link href="/demo" className="inline-flex items-center justify-center rounded-full border border-line bg-panel px-6 py-3.5 font-semibold hover:text-brand">
                Explore live demo
              </Link>
            </div>
            <p className="mt-4 text-sm text-muted">
              Try the demo without an account. Personal application tracking is coming soon.
            </p>
          </div>
          <Preview />
        </section>
        <Features />
        <FAQ />
      </main>
      <footer className="shell flex items-center justify-between border-t border-line py-8">
        <Brand />
        <a href="#top" className="flex items-center gap-2 text-sm font-medium hover:text-brand">
          Back to top <ArrowUp size={16} />
        </a>
      </footer>
    </>
  );
}
