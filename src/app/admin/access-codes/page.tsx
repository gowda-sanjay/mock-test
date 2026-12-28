import { KeyRound, UsersRound, Zap } from "lucide-react";
import {
  DashboardError,
  PageHeading,
  StatCard,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  AccessCodeManager,
  type AccessCodeListItem,
  type ActiveCollegeOption,
} from "./access-code-manager";
import { requireProfile } from "@/lib/auth/require-profile";

const PAGE_SIZE = 500;

export default async function AccessCodesPage() {
  const { profile, supabase } = await requireProfile("super_admin");
  const accessCodes: Omit<AccessCodeListItem, "college_name" | "college_code">[] =
    [];
  const collegeRecords: Array<{
    id: string;
    name: string;
    code: string;
    is_active: boolean;
  }> = [];
  let loadError: string | null = null;

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("access_codes")
      .select(
        "id, college_id, code, expires_at, max_uses, usage_count, is_active, created_at",
      )
      .order("created_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error("Failed to load access codes", error);
      loadError = "Access codes could not be loaded. Check the Supabase connection and admin RLS policies.";
      break;
    }

    const rows = data ?? [];
    accessCodes.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }

  if (!loadError) {
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("colleges")
        .select("id, name, code, is_active")
        .order("name", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        console.error("Failed to load colleges for access-code management", error);
        loadError =
          "College information for access codes could not be loaded. Check admin RLS policies.";
        break;
      }

      const rows = data ?? [];
      collegeRecords.push(...rows);

      if (rows.length < PAGE_SIZE) break;
    }
  }

  const colleges: ActiveCollegeOption[] = collegeRecords
    .filter((college) => college.is_active)
    .map(({ id, name, code }) => ({ id, name, code }));
  const collegesById = new Map(
    collegeRecords.map((college) => [college.id, college]),
  );

  const codeRows: AccessCodeListItem[] = accessCodes.map((item) => {
    const college = collegesById.get(item.college_id);
    return {
      ...item,
      college_name: college?.name ?? "Inactive or unavailable college",
      college_code: college?.code ?? "—",
    };
  });

  const activeCodes = codeRows.filter((code) => code.is_active).length;
  const usageCount = codeRows.reduce(
    (total, code) => total + code.usage_count,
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
        title="College access codes"
        description="Issue test-start codes, control their availability and track usage."
      />
      {loadError ? (
        <DashboardError message={loadError} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Total access codes"
              value={codeRows.length}
              description="Codes associated with colleges"
              icon={KeyRound}
              tone="blue"
            />
            <StatCard
              label="Active codes"
              value={activeCodes}
              description="Codes currently enabled"
              icon={Zap}
              tone="green"
            />
            <StatCard
              label="Test starts"
              value={usageCount}
              description="Successful test starts recorded by each code"
              icon={UsersRound}
              tone="cyan"
            />
          </div>
          <AccessCodeManager codes={codeRows} colleges={colleges} />
        </>
      )}
    </DashboardShell>
  );
}
