"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/require-profile";
import {
  adminPasswordChangeSchema,
  adminProfileUpdateSchema,
  platformSettingsSchema,
} from "@/lib/validations/platform-settings";

export type SettingsActionState = {
  status: "idle" | "success" | "error";
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

const initialError = (message: string): SettingsActionState => ({
  status: "error",
  message,
});

function formText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function imageType(bytes: Uint8Array) {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", extension: "png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  if (
    bytes.length >= 12 &&
    new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
  ) {
    return { mime: "image/webp", extension: "webp" };
  }
  return null;
}

export async function savePlatformSettingsAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const { profile, supabase } = await requireProfile("super_admin");
  const parsed = platformSettingsSchema.safeParse({
    instituteName: formText(formData, "instituteName"),
    platformName: formText(formData, "platformName"),
    contactEmail: formText(formData, "contactEmail"),
    contactNumber: formText(formData, "contactNumber"),
    websiteUrl: formText(formData, "websiteUrl"),
    tagline: formText(formData, "tagline"),
    brandNavy: formText(formData, "brandNavy"),
    brandBlue: formText(formData, "brandBlue"),
    brandCyan: formText(formData, "brandCyan"),
    backgroundColor: formText(formData, "backgroundColor"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Review the platform settings.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const logoEntry = formData.get("logo");
  const file = logoEntry instanceof File && logoEntry.size > 0 ? logoEntry : null;
  const removeLogo = formData.get("removeLogo") === "on";
  if (file && removeLogo) {
    return initialError("Choose a new logo or remove the current logo, not both.");
  }
  if (file && (file.size > 900 * 1024 || file.size === 0)) {
    return initialError("Logo files must be no larger than 900 KB.");
  }

  const { data: current, error: currentError } = await supabase
    .from("platform_settings")
    .select("logo_path")
    .eq("id", 1)
    .maybeSingle();
  if (currentError || !current) {
    console.error("Platform settings could not be read", {
      code: currentError?.code,
    });
    return initialError(
      "Platform settings are unavailable. Apply the Platform Settings migration and retry.",
    );
  }

  let newLogoPath: string | null = null;
  if (file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = imageType(bytes);
    if (!detected) {
      return initialError("Upload a valid PNG, JPEG, or WebP logo.");
    }

    newLogoPath = `logos/${randomUUID()}.${detected.extension}`;
    const { error: uploadError } = await supabase.storage
      .from("platform-branding")
      .upload(newLogoPath, bytes, {
        cacheControl: "3600",
        contentType: detected.mime,
        upsert: false,
      });
    if (uploadError) {
      console.error("Platform logo upload failed", { code: uploadError.name });
      return initialError(
        "The logo could not be uploaded. Apply the Storage policies from the settings migration and retry.",
      );
    }
  }

  const logoPath = removeLogo
    ? null
    : newLogoPath ?? current.logo_path;
  const { error: updateError } = await supabase
    .from("platform_settings")
    .upsert(
      {
        id: 1,
        institute_name: parsed.data.instituteName,
        platform_name: parsed.data.platformName,
        logo_path: logoPath,
        contact_email: parsed.data.contactEmail ?? null,
        contact_number: parsed.data.contactNumber ?? null,
        website_url: parsed.data.websiteUrl ?? null,
        tagline: parsed.data.tagline,
        brand_navy: parsed.data.brandNavy.toUpperCase(),
        brand_blue: parsed.data.brandBlue.toUpperCase(),
        brand_cyan: parsed.data.brandCyan.toUpperCase(),
        background_color: parsed.data.backgroundColor.toUpperCase(),
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );

  if (updateError) {
    if (newLogoPath) {
      const { error: cleanupError } = await supabase.storage
        .from("platform-branding")
        .remove([newLogoPath]);
      if (cleanupError) {
        console.error("Uncommitted platform logo cleanup failed", {
          code: cleanupError.name,
        });
      }
    }
    console.error("Platform settings update failed", { code: updateError.code });
    return initialError("Platform settings could not be saved. Please retry.");
  }

  const previousLogoPath = current.logo_path;
  if (
    previousLogoPath &&
    previousLogoPath !== logoPath &&
    (newLogoPath || removeLogo)
  ) {
    const { error: removeError } = await supabase.storage
      .from("platform-branding")
      .remove([previousLogoPath]);
    if (removeError) {
      console.error("Previous platform logo cleanup failed", {
        code: removeError.name,
      });
      revalidatePath("/admin/settings");
      return {
        status: "success",
        message:
          "Settings were saved, but the previous logo could not be removed from Storage.",
      };
    }
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/dashboard");
  return { status: "success", message: "Platform settings saved." };
}

export async function updateAdminProfileAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const { profile, supabase } = await requireProfile("super_admin");
  const parsed = adminProfileUpdateSchema.safeParse({
    fullName: formText(formData, "fullName"),
    contactNumber: formText(formData, "contactNumber"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Review your profile details.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      contact_number: parsed.data.contactNumber ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", profile.id)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("Super Admin profile update failed", { code: error?.code });
    return initialError("Your profile could not be updated. Please retry.");
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/dashboard");
  return { status: "success", message: "Your profile was updated." };
}

export async function changeAdminPasswordAction(
  _previousState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const { profile, supabase } = await requireProfile("super_admin");
  const parsed = adminPasswordChangeSchema.safeParse({
    currentPassword: formText(formData, "currentPassword"),
    newPassword: formText(formData, "newPassword"),
    confirmPassword: formText(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Review the password fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { error: verificationError } = await supabase.auth.signInWithPassword({
    email: profile.email,
    password: parsed.data.currentPassword,
  });
  if (verificationError) {
    return initialError("The current password could not be verified.");
  }

  const { error: passwordError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });
  if (passwordError) {
    console.error("Super Admin password update failed", {
      status: passwordError.status,
    });
    return initialError(
      "The password could not be changed. Check the password policy and retry.",
    );
  }

  revalidatePath("/admin/settings");
  return { status: "success", message: "Your password was changed." };
}
