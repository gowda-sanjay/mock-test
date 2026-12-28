import { PortalBrandBanner } from "@/components/branding/portal-branding";
import {
  DashboardError,
  PageHeading,
  Panel,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import { StudentProfileForm } from "./profile-form";

export default async function StudentProfilePage() {
  const { profile, supabase } = await requireProfile("student");

  let hasLoadError = false;
  let address: string | null = null;
  let gender: string | null = null;
  let collegeName: string | null = null;

  try {
    const [detailsResult, collegeResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("address, gender")
        .eq("id", profile.id)
        .maybeSingle(),
      profile.college_id
        ? supabase
            .from("colleges")
            .select("name")
            .eq("id", profile.college_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (detailsResult.error || collegeResult.error) {
      hasLoadError = true;
      console.error("Failed to load student profile details", {
        detailsCode: detailsResult.error?.code,
        collegeCode: collegeResult.error?.code,
      });
    } else {
      address = detailsResult.data?.address ?? null;
      gender = detailsResult.data?.gender ?? null;
      collegeName = collegeResult.data?.name ?? null;
    }
  } catch {
    hasLoadError = true;
    console.error("Student profile detail query failed unexpectedly");
  }

  return (
    <DashboardShell
      portal="student"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Student workspace"
        title="My profile"
        description="Review your registered details and update the profile fields available to students."
      />
      <PortalBrandBanner />

      {hasLoadError ? (
        <DashboardError message="Your profile details could not be loaded. Check your connection or try again." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[.72fr_1.28fr]">
          <Panel
            title="Account details"
            description="These details are managed by your account and college administration."
          >
            <dl className="space-y-5">
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Account email
                </dt>
                <dd className="mt-1 break-all text-sm font-semibold text-[#0A1F44]">
                  {profile.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Account role
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[#0A1F44]">
                  Student
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">College</dt>
                <dd className="mt-1 text-sm font-semibold text-[#0A1F44]">
                  {collegeName ?? "Not assigned"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Account status
                </dt>
                <dd className="mt-1 text-sm font-semibold text-emerald-700">
                  Active
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Account created
                </dt>
                <dd className="mt-1 text-sm text-slate-700">
                  {new Date(profile.created_at).toLocaleString()}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Editable profile"
            description="Only your permitted profile fields can be updated."
          >
            <StudentProfileForm
              fullName={profile.full_name}
              contactNumber={profile.contact_number}
              qualification={profile.qualification}
              department={profile.department}
              semester={profile.semester}
              cgpa={profile.cgpa}
              address={address}
              gender={gender}
            />
          </Panel>
        </div>
      )}
    </DashboardShell>
  );
}
