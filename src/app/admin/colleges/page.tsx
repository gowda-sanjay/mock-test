import {
  Building2,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import {
  DashboardError,
  PageHeading,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  CollegeManager,
  type CollegeListItem,
} from "./college-manager";
import { requireProfile } from "@/lib/auth/require-profile";

const PAGE_SIZE = 500;

export default async function CollegesPage() {
  const { profile, supabase } = await requireProfile("super_admin");
  const colleges: CollegeListItem[] = [];
  let loadError: string | null = null;

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("colleges")
      .select(
        "id, name, code, address, contact_email, contact_phone, is_active, created_at, profiles(count)",
      )
      .eq("profiles.role", "student")
      .order("created_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error("Failed to load colleges", error);
      loadError = "College records could not be loaded. Check the Supabase connection and admin RLS policies.";
      break;
    }

    const rows = data ?? [];
    colleges.push(
      ...rows.map((college) => ({
        id: college.id,
        name: college.name,
        code: college.code,
        address: college.address,
        contact_email: college.contact_email,
        contact_phone: college.contact_phone,
        is_active: college.is_active,
        created_at: college.created_at,
        student_count: college.profiles?.[0]?.count ?? 0,
      })),
    );

    if (rows.length < PAGE_SIZE) break;
  }

  const activeCount = colleges.filter((college) => college.is_active).length;
  const studentCount = colleges.reduce(
    (total, college) => total + college.student_count,
    0,
  );

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Administration"
        title="College management"
        description="Manage institutions, registration status and college access."
      />
      {loadError ? (
        <DashboardError message={loadError} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Registered colleges"
              value={colleges.length}
              description="All college records"
              icon={Building2}
              tone="blue"
            />
            <StatCard
              label="Active colleges"
              value={activeCount}
              description="Available for college-linked workflows"
              icon={ShieldCheck}
              tone="green"
            />
            <StatCard
              label="Linked students"
              value={studentCount}
              description="Student profiles assigned to these colleges"
              icon={GraduationCap}
              tone="cyan"
            />
          </div>
          <CollegeManager colleges={colleges} />
        </>
      )}
    </DashboardShell>
  );
}
