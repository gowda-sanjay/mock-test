import packageInfo from "../../../../package.json";
import { z } from "zod";
import {
  Building2,
  CalendarDays,
  CircleCheck,
  CircleX,
  Database,
  Fingerprint,
  Server,
  ShieldCheck,
} from "lucide-react";
import {
  DashboardError,
  PageHeading,
  Panel,
} from "@/components/dashboard/dashboard-ui";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  platformSettingsRowSchema,
} from "@/lib/validations/platform-settings";
import { AdminPasswordForm, AdminProfileForm, PlatformSettingsForm } from "./settings-forms";
import { AuditLogTable, type AuditLogEntry } from "./audit-log";

const auditRowsSchema = z.array(
  z.object({
    id: z.uuid(),
    actor_id: z.uuid().nullable(),
    action: z.string(),
    entity_type: z.string(),
    entity_id: z.uuid().nullable(),
    metadata: z.record(z.string(), z.unknown()),
    created_at: z.iso.datetime({ offset: true }),
  }),
);

const actorRowsSchema = z.array(
  z.object({
    id: z.uuid(),
    full_name: z.string(),
    role: z.enum(["super_admin", "student"]),
  }),
);

const changedFieldsSchema = z.array(z.string());

export default async function AdminSettingsPage() {
  const { profile, supabase } = await requireProfile("super_admin");
  const [settingsResult, auditResult] = await Promise.all([
    supabase.from("platform_settings").select("*").eq("id", 1).maybeSingle(),
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, entity_type, entity_id, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const parsedSettings = platformSettingsRowSchema.safeParse(settingsResult.data);
  const parsedAudit = auditRowsSchema.safeParse(auditResult.data ?? []);
  const actorIds = parsedAudit.success
    ? [...new Set(parsedAudit.data.map((row) => row.actor_id).filter(
        (id): id is string => id !== null,
      ))]
    : [];
  const actorsResult = actorIds.length
    ? await supabase.from("profiles").select("id, full_name, role").in("id", actorIds)
    : { data: [], error: null };
  const parsedActors = actorRowsSchema.safeParse(actorsResult.data ?? []);

  let settingsError: string | null = null;
  if (settingsResult.error || !parsedSettings.success) {
    console.error("Platform settings query failed", {
      code: settingsResult.error?.code ?? "invalid_data",
    });
    settingsError =
      "Platform settings could not be loaded. Apply the Platform Settings & Security migration, then retry.";
  }

  let auditError: string | null = null;
  if (auditResult.error || !parsedAudit.success || actorsResult.error || !parsedActors.success) {
    console.error("Administrative audit log query failed", {
      code:
        auditResult.error?.code ??
        actorsResult.error?.code ??
        "invalid_data",
    });
    auditError =
      "Audit history could not be loaded. Verify the audit-log RLS policy and migration.";
  }

  const actorById = new Map(
    (parsedActors.success ? parsedActors.data : []).map((actor) => [
      actor.id,
      { name: actor.full_name, role: actor.role },
    ]),
  );
  const auditEntries: AuditLogEntry[] =
    parsedAudit.success && parsedActors.success
      ? parsedAudit.data.map((entry) => {
          const actor = entry.actor_id ? actorById.get(entry.actor_id) : undefined;
          const metadata = entry.metadata;
          const fields = changedFieldsSchema.safeParse(metadata.changed_fields);
          return {
            id: entry.id,
            actor_name: actor?.name ?? (entry.actor_id ? "Unknown account" : "System / Auth flow"),
            actor_role: actor?.role ?? "system",
            action: entry.action,
            entity_type: entry.entity_type,
            entity_id: entry.entity_id,
            changed_fields: fields.success ? fields.data : [],
            created_at: entry.created_at,
          };
        })
      : [];

  const settings = parsedSettings.success ? parsedSettings.data : null;
  const logoUrl =
    settings?.logo_path
      ? supabase.storage.from("platform-branding").getPublicUrl(settings.logo_path).data.publicUrl
      : null;

  return (
    <DashboardShell
      portal="admin"
      name={profile.full_name}
      email={profile.email}
    >
      <PageHeading
        eyebrow="Administration"
        title="Platform settings & security"
        description="Manage platform identity, your Super Admin account, and the read-only administrative audit trail."
      />

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Panel
          title="Super Admin profile"
          description="Update your own display name and contact number. Your role and sign-in email are read-only here."
        >
          <div className="mb-5 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-slate-500">Account email</p>
              <p className="mt-1 break-all text-sm font-semibold text-[#0A1F44]">
                {profile.email}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Account role</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A1F44]">
                <ShieldCheck size={15} /> Super Admin
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Account created</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-700">
                <CalendarDays size={15} /> {new Date(profile.created_at).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Account status</p>
              <p className={`mt-1 inline-flex items-center gap-1.5 text-sm font-semibold ${profile.is_active ? "text-emerald-700" : "text-red-700"}`}>
                {profile.is_active ? <CircleCheck size={15} /> : <CircleX size={15} />}
                {profile.is_active ? "Active" : "Inactive"}
              </p>
            </div>
          </div>
          <AdminProfileForm
            fullName={profile.full_name}
            contactNumber={profile.contact_number}
          />
        </Panel>

        <Panel
          title="System information"
          description="Safe operational details only; no credentials or infrastructure identifiers are displayed."
        >
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-100 p-4">
              <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Building2 size={15} /> Application
              </dt>
              <dd className="mt-2 text-sm font-semibold text-[#0A1F44]">
                SynSphere-SynKode Assessment Portal
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 p-4">
              <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Server size={15} /> Application version
              </dt>
              <dd className="mt-2 text-sm font-semibold text-[#0A1F44]">
                {packageInfo.version}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 p-4">
              <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Fingerprint size={15} /> Environment
              </dt>
              <dd className="mt-2 text-sm font-semibold capitalize text-[#0A1F44]">
                {process.env.NODE_ENV}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 p-4">
              <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Database size={15} /> Database connectivity
              </dt>
              <dd className="mt-2 text-sm font-semibold text-emerald-700">
                Connected · authenticated profile query succeeded
              </dd>
            </div>
          </dl>
        </Panel>
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Panel
          title="Platform identity and branding"
          description="Public-facing organization details and logo. The logo is stored in a public, image-only Supabase Storage bucket."
        >
          {settingsError ? (
            <DashboardError message={settingsError} />
          ) : settings ? (
            <PlatformSettingsForm settings={settings} logoUrl={logoUrl} />
          ) : (
            <DashboardError message="Platform settings are unavailable." />
          )}
        </Panel>
        <Panel
          title="Change password"
          description="Verify your current password before setting a new password. Use at least 12 characters."
        >
          <AdminPasswordForm />
        </Panel>
      </div>

      <Panel
        title="Administrative audit history"
        description="Recent platform changes, administrative decisions, and student-profile events. Sensitive values and access-code contents are not stored in event descriptions."
      >
        {auditError ? (
          <DashboardError message={auditError} />
        ) : (
          <AuditLogTable entries={auditEntries} />
        )}
      </Panel>
    </DashboardShell>
  );
}
