import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getSiteOrigin } from "@/lib/auth/email-verification";
import { createClient } from "@/lib/supabase/server";

function isVerificationType(value: string | null): value is EmailOtpType {
  return value === "email" || value === "signup";
}

function verificationLocation(status: "success" | "error") {
  const origin = getSiteOrigin();
  if (!origin) return `/auth/verified?status=error&reason=configuration`;
  return new URL(`/auth/verified?status=${status}`, origin).toString();
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const configuredOrigin = getSiteOrigin();
  if (!configuredOrigin || url.origin !== configuredOrigin) {
    redirect(verificationLocation("error"));
  }

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const rawType = url.searchParams.get("type");
  const supabase = await createClient();
  let verified = false;

  if (code) {
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error("Email confirmation code exchange failed", {
          code: error.code,
        });
      } else {
        verified = true;
      }
    } catch {
      console.error("Email confirmation code exchange failed");
    }
  } else if (tokenHash && isVerificationType(rawType)) {
    try {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType,
      });
      if (error) {
        console.error("Email verification token was not accepted", {
          code: error.code,
        });
      } else {
        verified = true;
      }
    } catch {
      console.error("Email verification token could not be validated");
    }
  }

  redirect(verificationLocation(verified ? "success" : "error"));
}
