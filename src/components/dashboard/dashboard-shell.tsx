"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpenCheck,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  TicketCheck,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { publicPlatformBrandingSchema } from "@/lib/validations/platform-settings";
import { portalBranding } from "@/lib/branding";

type Portal = "admin" | "student";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

type DashboardBranding = {
  instituteName: string;
  platformName: string;
  tagline: string;
  navy: string;
  blue: string;
  cyan: string;
  background: string;
};

const defaultBranding: DashboardBranding = {
  instituteName: "SynSphere Technologies Pvt Ltd",
  platformName: "SynSphere-SynKode Assessment Portal",
  tagline: "Assess. Analyze. Achieve.",
  navy: "#0A1F44",
  blue: "#3B82F6",
  cyan: "#06B6D4",
  background: "#FAFAFA",
};

const adminItems: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Manage Colleges", href: "/admin/colleges", icon: Building2 },
  { label: "Manage Access Codes", href: "/admin/access-codes", icon: TicketCheck },
  { label: "Manage Students", href: "/admin/students", icon: UsersRound },
  { label: "Question Bank", href: "/admin/questions", icon: BookOpenCheck },
  { label: "Manage Tests", href: "/admin/tests", icon: ClipboardCheck },
  { label: "Schedule Tests", href: "/admin/schedules", icon: CalendarDays },
  { label: "Results & Approvals", href: "/admin/results", icon: ShieldCheck },
  { label: "Reports & Analytics", href: "/admin/reports", icon: FileBarChart },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

const studentItems: NavItem[] = [
  { label: "Dashboard", href: "/student/dashboard", icon: LayoutDashboard },
  { label: "Available Tests", href: "/student/available-tests", icon: ClipboardCheck },
  { label: "My Test History", href: "/student/history", icon: CalendarDays },
  { label: "My Results", href: "/student/results", icon: BarChart3 },
  { label: "My Profile", href: "/student/profile", icon: UserRound },
];

function Navigation({
  items,
  pathname,
  onNavigate,
  activeColor,
}: {
  items: NavItem[];
  pathname: string;
  onNavigate: () => void;
  activeColor: string;
}) {
  return (
    <nav aria-label="Main navigation" className="space-y-1">
      {items.map(({ label, href, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            style={active ? { backgroundColor: activeColor } : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active
                ? "text-white shadow-sm"
                : "text-slate-600 hover:bg-blue-50 hover:text-[#0A1F44]"
            }`}
          >
            <Icon size={18} strokeWidth={1.9} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function DashboardShell({
  portal,
  name,
  email,
  children,
}: {
  portal: Portal;
  name: string;
  email: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [branding, setBranding] = useState(defaultBranding);
  const items = portal === "admin" ? adminItems : studentItems;
  const roleLabel = portal === "admin" ? "Super Admin" : "Student";

  useEffect(() => {
    let active = true;
    async function loadBranding() {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_public_platform_branding");
      if (error) {
        console.error("Public platform branding could not be loaded", {
          code: error.code,
        });
        return;
      }

      const parsed = publicPlatformBrandingSchema.safeParse(data);
      if (!parsed.success) {
        console.error("Public platform branding returned an invalid response");
        return;
      }
      if (!active) return;

      const value = parsed.data;
      setBranding({
        instituteName: value.institute_name,
        platformName: value.platform_name,
        tagline: value.tagline,
        navy: value.brand_navy,
        blue: value.brand_blue,
        cyan: value.brand_cyan,
        background: value.background_color,
      });
    }

    void loadBranding().catch(() => {
      console.error("Public platform branding could not be loaded");
    });
    return () => {
      active = false;
    };
  }, []);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        setLogoutError("Unable to sign out. Please try again.");
        setLoggingOut(false);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setLogoutError("Unable to sign out. Please try again.");
      setLoggingOut(false);
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link
        href={portal === "admin" ? "/admin/dashboard" : "/student/dashboard"}
        className="mb-8 flex items-center gap-3 px-2"
      >
        <Image
          src={portalBranding.academy.logoPath}
          alt=""
          width={48}
          height={48}
          className="size-12 shrink-0 object-contain"
        />
        <span className="min-w-0">
          <span
            title={branding.platformName}
            className="block truncate text-sm font-bold tracking-tight text-[#0A1F44]"
          >
            {branding.platformName}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {branding.instituteName}
          </span>
        </span>
      </Link>
      <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.17em] text-slate-400">
        {portal === "admin" ? "Administration" : "Student workspace"}
      </p>
      <Navigation
        items={items}
        pathname={pathname}
        onNavigate={() => setMobileOpen(false)}
        activeColor={branding.blue}
      />
      <div className="mt-auto border-t border-slate-100 pt-4">
        {logoutError && (
          <p role="alert" className="mb-2 px-2 text-xs text-red-600">
            {logoutError}
          </p>
        )}
        <button
          type="button"
          onClick={logout}
          disabled={loggingOut}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
        >
          <LogOut size={18} />
          {loggingOut ? "Signing out..." : "Logout"}
        </button>
        <p className="mt-5 px-2 text-xs text-slate-400">
          {branding.tagline}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0A1F44]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white p-5 md:block">
        {sidebar}
      </aside>
      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7">
          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
            className="grid size-10 place-items-center rounded-lg border border-slate-200 text-slate-600 md:hidden"
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <div className="hidden text-sm text-slate-500 md:block">
            {branding.instituteName} <span className="mx-2 text-slate-300">/</span>
            <span className="font-semibold text-[#0A1F44]">{roleLabel}</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-[#0A1F44]">{name}</p>
              <p className="text-xs text-slate-500">{roleLabel}</p>
            </div>
            <div
              title={email}
              className="grid size-10 place-items-center rounded-full bg-[#eaf2ff] text-sm font-bold text-[#2563eb]"
            >
              {name
                .split(/\s+/)
                .map((part) => part[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
          </div>
        </header>
        {mobileOpen && (
          <div className="fixed inset-0 top-[72px] z-30 bg-slate-900/30 md:hidden">
            <aside className="h-full w-[min(20rem,85vw)] border-r border-slate-200 bg-white p-5 shadow-xl">
              {sidebar}
            </aside>
          </div>
        )}
        <main
          className="mx-auto min-h-[calc(100vh-72px)] w-full max-w-[1500px] p-4 sm:p-7 lg:p-9"
          style={{ backgroundColor: branding.background }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
