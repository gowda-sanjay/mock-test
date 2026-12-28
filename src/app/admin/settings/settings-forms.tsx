"use client";

import Image from "next/image";
import { useActionState } from "react";
import {
  changeAdminPasswordAction,
  savePlatformSettingsAction,
  updateAdminProfileAction,
  type SettingsActionState,
} from "./actions";

const initialState: SettingsActionState = { status: "idle", message: "" };

function ActionMessage({ state }: { state: SettingsActionState }) {
  if (!state.message) return null;
  return (
    <div
      role={state.status === "error" ? "alert" : "status"}
      className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
        state.status === "error"
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {state.message}
    </div>
  );
}

function FieldError({ value }: { value?: string[] }) {
  return value?.[0] ? (
    <span className="mt-1 block text-xs font-normal text-red-600">
      {value[0]}
    </span>
  ) : null;
}

const inputClass =
  "mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100";
const labelClass = "text-sm font-semibold text-slate-700";

export function PlatformSettingsForm({
  settings,
  logoUrl,
}: {
  settings: {
    institute_name: string;
    platform_name: string;
    logo_path: string | null;
    contact_email: string | null;
    contact_number: string | null;
    website_url: string | null;
    tagline: string;
    brand_navy: string;
    brand_blue: string;
    brand_cyan: string;
    background_color: string;
  };
  logoUrl: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    savePlatformSettingsAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-5">
      <ActionMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Institute / company name
          <input
            name="instituteName"
            required
            minLength={2}
            maxLength={180}
            defaultValue={settings.institute_name}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.instituteName} />
        </label>
        <label className={labelClass}>
          Platform name
          <input
            name="platformName"
            required
            minLength={2}
            maxLength={180}
            defaultValue={settings.platform_name}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.platformName} />
        </label>
        <label className={labelClass}>
          Contact email
          <input
            name="contactEmail"
            type="email"
            maxLength={254}
            defaultValue={settings.contact_email ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.contactEmail} />
        </label>
        <label className={labelClass}>
          Contact number
          <input
            name="contactNumber"
            type="tel"
            maxLength={25}
            defaultValue={settings.contact_number ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.contactNumber} />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Website URL
          <input
            name="websiteUrl"
            type="url"
            maxLength={2048}
            placeholder="https://example.com"
            defaultValue={settings.website_url ?? ""}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.websiteUrl} />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Platform tagline
          <input
            name="tagline"
            required
            maxLength={160}
            defaultValue={settings.tagline}
            className={inputClass}
          />
          <FieldError value={state.fieldErrors?.tagline} />
        </label>
      </div>

      <fieldset className="rounded-xl border border-slate-200 p-4">
        <legend className="px-2 text-sm font-semibold text-[#0A1F44]">
          Branding colors
        </legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ["brandNavy", "Navy", settings.brand_navy],
            ["brandBlue", "Electric blue", settings.brand_blue],
            ["brandCyan", "Cyan accent", settings.brand_cyan],
            ["backgroundColor", "Background", settings.background_color],
          ] as const).map(([name, label, value]) => (
            <label key={name} className={labelClass}>
              {label}
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  name={name}
                  defaultValue={value}
                  aria-label={`${label} color`}
                  className="h-10 w-12 cursor-pointer rounded border border-slate-300 bg-white p-1"
                />
                <span className="font-mono text-xs font-normal text-slate-500">
                  {value.toUpperCase()}
                </span>
              </div>
              <FieldError value={state.fieldErrors?.[name]} />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <label className={labelClass}>
            Platform logo
            <input
              type="file"
              name="logo"
              accept="image/png,image/jpeg,image/webp"
              className="mt-1.5 block w-full text-sm font-normal text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              PNG, JPEG, or WebP; maximum 900 KB. SVG files are not accepted.
            </span>
          </label>
          {settings.logo_path && (
            <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" name="removeLogo" />
              Remove the current logo
            </label>
          )}
        </div>
        {logoUrl ? (
          <div className="grid size-24 place-items-center rounded-xl border border-slate-200 bg-white p-2">
            <Image
              src={logoUrl}
              alt="Current platform logo"
              width={88}
              height={88}
              unoptimized
              className="max-h-20 max-w-20 object-contain"
            />
          </div>
        ) : (
          <div className="grid size-24 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
            No logo
          </div>
        )}
      </div>

      <div className="flex justify-end border-t border-slate-100 pt-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[#0A1F44] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Saving settings..." : "Save platform settings"}
        </button>
      </div>
    </form>
  );
}

export function AdminProfileForm({
  fullName,
  contactNumber,
}: {
  fullName: string;
  contactNumber: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateAdminProfileAction,
    initialState,
  );
  return (
    <form action={formAction} className="space-y-4">
      <ActionMessage state={state} />
      <label className={`${labelClass} block`}>
        Full name
        <input
          name="fullName"
          required
          minLength={2}
          maxLength={120}
          defaultValue={fullName}
          className={inputClass}
        />
        <FieldError value={state.fieldErrors?.fullName} />
      </label>
      <label className={`${labelClass} block`}>
        Contact number
        <input
          name="contactNumber"
          type="tel"
          maxLength={25}
          defaultValue={contactNumber ?? ""}
          className={inputClass}
        />
        <FieldError value={state.fieldErrors?.contactNumber} />
      </label>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
        >
          {pending ? "Saving..." : "Update profile"}
        </button>
      </div>
    </form>
  );
}

export function AdminPasswordForm() {
  const [state, formAction, pending] = useActionState(
    changeAdminPasswordAction,
    initialState,
  );
  return (
    <form action={formAction} className="space-y-4">
      <ActionMessage state={state} />
      <label className={`${labelClass} block`}>
        Current password
        <input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
        <FieldError value={state.fieldErrors?.currentPassword} />
      </label>
      <label className={`${labelClass} block`}>
        New password
        <input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          className={inputClass}
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          Use at least 12 characters.
        </span>
        <FieldError value={state.fieldErrors?.newPassword} />
      </label>
      <label className={`${labelClass} block`}>
        Confirm new password
        <input
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          className={inputClass}
        />
        <FieldError value={state.fieldErrors?.confirmPassword} />
      </label>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[#0A1F44] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123b70] disabled:opacity-60"
        >
          {pending ? "Changing password..." : "Change password"}
        </button>
      </div>
    </form>
  );
}
