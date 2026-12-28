import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Clock3,
  KeyRound,
  LockKeyhole,
  MailCheck,
  MonitorPlay,
  ShieldCheck,
  UserRoundPlus,
  UsersRound,
  FileCheck2,
  Send,
  Users,
} from "lucide-react";
import { portalBranding } from "@/lib/branding";

const features = [
  {
    icon: BookOpenCheck,
    title: "Smart Assessments",
    text: "Create secure instant and scheduled aptitude tests in minutes.",
  },
  {
    icon: BarChart3,
    title: "Actionable Analytics",
    text: "Turn student performance into clear, decision-ready insights.",
  },
  {
    icon: ShieldCheck,
    title: "Controlled Results",
    text: "Review, approve and publish every result with a complete audit trail.",
  },
];

const workflowSteps = [
  {
    icon: UserRoundPlus,
    title: "Register",
    text: "Create a student account with your college and academic details.",
  },
  {
    icon: MailCheck,
    title: "Verify and sign in",
    text: "Confirm your email address, then sign in to your student workspace.",
  },
  {
    icon: ClipboardCheck,
    title: "Choose an assessment",
    text: "Browse assessments that are available to your account and college.",
  },
  {
    icon: KeyRound,
    title: "Enter the access code",
    text: "Provide the valid college access code to start an eligible test.",
  },
  {
    icon: MonitorPlay,
    title: "Take the examination",
    text: "Answer questions during the timed assessment and track your progress.",
  },
  {
    icon: Send,
    title: "Submit and calculate",
    text: "At the time limit, the attempt is submitted and answers are scored.",
  },
  {
    icon: BadgeCheck,
    title: "Admin reviews",
    text: "A Super Admin reviews the result and approves or rejects it.",
  },
  {
    icon: Eye,
    title: "View published results",
    text: "Once published, the result becomes available in the student portal.",
  },
];

const securityFeatures = [
  {
    icon: LockKeyhole,
    title: "Student authentication",
    text: "Sign-in uses Supabase Authentication and email verification; account status is checked by portal workflows.",
  },
  {
    icon: KeyRound,
    title: "College-based test access",
    text: "Test eligibility and access-code validation are checked against the student's college and the test's targeting rules.",
  },
  {
    icon: ShieldCheck,
    title: "Super Admin authorization",
    text: "Administrative routes and actions check Super Admin access, with database policies and RPC authorization checks.",
  },
  {
    icon: UsersRound,
    title: "Student data privacy",
    text: "Student profile access is scoped by ownership and administrative authorization; analytics are presented as aggregates.",
  },
  {
    icon: FileCheck2,
    title: "Protected examination answers",
    text: "Student exam views provide question content without answer-key fields; answer saving and scoring use attempt-aware server workflows.",
  },
  {
    icon: BadgeCheck,
    title: "Controlled result publication",
    text: "Results follow an administrative review and publication workflow before they appear to students.",
  },
  {
    icon: ClipboardCheck,
    title: "Authorized, audited exports",
    text: "Student-data exports require active Super Admin access and successful exports record their type, filters, and row count without recording student details.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f7f9fc] text-[#0b1f3a]">
      <header className="border-b border-[#e5eaf1] bg-white/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <Link href="/" className="flex items-center gap-3" aria-label="SynSphere-SynKode home">
            <Image
              src={portalBranding.academy.logoPath}
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0 object-contain"
            />
            <div>
              <p className="text-[15px] font-bold leading-tight">SynSphere-SynKode</p>
              <p className="text-xs text-[#65758b]">Assessment Portal</p>
            </div>
          </Link>
          <nav className="hidden items-center gap-8 text-sm font-semibold text-[#41546b] md:flex">
            <a href="#features">Features</a>
            <a href="#process">How it works</a>
            <a href="#security">Security</a>
            <a href="#about-contact">About / Contact</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-[#edf3fa]">
              Sign in
            </Link>
            <Link href="/register" className="hidden rounded-lg bg-[#1769e0] px-4 py-2.5 text-sm font-semibold text-white shadow-sm sm:block">
              Register
            </Link>
          </div>
        </div>
        <nav
          aria-label="Homepage sections"
          className="flex items-center gap-6 overflow-x-auto border-t border-[#e5eaf1] px-5 py-3 text-xs font-semibold text-[#41546b] md:hidden"
        >
          <a className="shrink-0" href="#process">How it works</a>
          <a className="shrink-0" href="#security">Security</a>
        </nav>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-y-0 right-0 w-1/3 bg-[radial-gradient(circle_at_center,#dceaff_0,transparent_65%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:py-24">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d6e4f7] bg-white px-3 py-1.5 text-xs font-bold text-[#1769e0]">
              <CheckCircle2 size={14} /> SynKode Academy&apos;s assessment platform
            </div>
            <h1 className="max-w-3xl text-5xl font-bold leading-[1.06] tracking-tight text-[#0b1f3a] sm:text-6xl">
              Assess. <span className="text-[#1769e0]">Analyze.</span> Achieve.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-[#5c6d82]">
              Conduct reliable aptitude assessments, manage college cohorts, and turn every result into measurable progress.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="inline-flex items-center gap-2 rounded-lg bg-[#1769e0] px-5 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(23,105,224,.22)]">
                Register as student <ArrowRight size={17} />
              </Link>
              <Link href="/login" className="inline-flex items-center gap-2 rounded-lg border border-[#cad5e3] bg-white px-5 py-3.5 text-sm font-bold">
                Access portal
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-6 text-sm text-[#52657b]">
              <span className="flex items-center gap-2"><Clock3 size={16} /> Timed examinations</span>
              <span className="flex items-center gap-2"><Users size={16} /> College cohorts</span>
              <span className="flex items-center gap-2"><ShieldCheck size={16} /> Secure evaluations</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div className="absolute -left-5 -top-5 size-24 rounded-full bg-[#dfeaff]" />
            <div className="relative rounded-2xl border border-[#dde5ef] bg-white p-5 shadow-[0_24px_60px_rgba(36,66,106,.12)]">
              <div className="flex items-center justify-between border-b border-[#edf1f5] pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.16em] text-[#7c8ba0]">Performance</p>
                  <p className="mt-1 text-lg font-bold">Aptitude Overview</p>
                </div>
                <span className="rounded-md bg-[#edf7f1] px-2.5 py-1 text-xs font-bold text-[#24845a]">On track</span>
              </div>
              <div className="grid grid-cols-3 gap-3 py-5">
                {[["82%", "Accuracy"], ["48", "Attempted"], ["18 min", "Avg. time"]].map(([value, label]) => (
                  <div key={label} className="rounded-xl bg-[#f6f8fb] p-3">
                    <p className="text-xl font-bold">{value}</p>
                    <p className="mt-1 text-xs text-[#73839a]">{label}</p>
                  </div>
                ))}
              </div>
              <div className="flex h-36 items-end gap-3 rounded-xl border border-[#edf1f5] px-5 pb-4 pt-6">
                {[42, 58, 49, 68, 61, 78, 72, 86, 82, 91].map((height, index) => (
                  <div key={index} className="flex-1 rounded-t-sm bg-[#9cc1f5]" style={{ height: `${height}%` }}>
                    {index === 9 && <div className="h-full rounded-t-sm bg-[#1769e0]" />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-y border-[#e8edf4] bg-white">
        <div className="mx-auto grid max-w-7xl gap-4 px-5 py-10 lg:grid-cols-3 lg:px-8">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4 rounded-xl p-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#edf4ff] text-[#1769e0]">
                <Icon size={21} />
              </div>
              <div>
                <h2 className="font-bold">{title}</h2>
                <p className="mt-1 text-sm leading-6 text-[#6a7b8e]">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section
        id="process"
        className="scroll-mt-6 bg-[#f7f9fc] px-5 py-16 sm:py-20 lg:px-8"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#1769e0]">
              Student assessment journey
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl">
              How it works
            </h2>
            <p className="mt-4 text-sm leading-6 text-[#5c6d82] sm:text-base">
              From account setup to published results, each step has a clear
              place in the assessment workflow.
            </p>
          </div>

          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {workflowSteps.map(({ icon: Icon, title, text }, index) => (
              <li
                key={title}
                className="relative rounded-2xl border border-[#e0e7f0] bg-white p-5 shadow-[0_8px_24px_rgba(36,66,106,.05)]"
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-[#edf4ff] text-[#1769e0]">
                    <Icon size={21} aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold tracking-wider text-[#9aabc0]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-5 font-bold text-[#0b1f3a]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#6a7b8e]">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        id="security"
        className="scroll-mt-6 bg-[#0b2d5c] px-5 py-16 text-white sm:py-20 lg:px-8"
      >
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#9bc2fa]">
              Built into the workflow
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Security and privacy
            </h2>
            <p className="mt-4 text-sm leading-6 text-blue-100/80 sm:text-base">
              The portal uses layered application and database controls to
              support account, assessment, result, and export workflows.
            </p>
          </div>

          <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {securityFeatures.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="rounded-2xl border border-white/10 bg-white/[.06] p-5"
              >
                <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-[#9bc2fa]">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-blue-100/75">{text}</p>
              </li>
            ))}
          </ul>

          <p className="mt-8 border-t border-white/10 pt-5 text-xs leading-5 text-blue-100/60">
            These descriptions reflect application and database code. Effective
            protections depend on deploying and verifying the corresponding
            configuration and Supabase migrations; they are not a certification
            or guarantee.
          </p>
        </div>
      </section>
    </main>
  );
}
