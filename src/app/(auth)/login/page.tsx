"use client";

import Link from "next/link";
import { LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { loginSchema } from "@/lib/validations/auth";
import { PortalBrandIdentity } from "@/components/branding/portal-branding";
import { portalBranding } from "@/lib/branding";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const submitting = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const form = new FormData(event.currentTarget);
    const credentials = loginSchema.safeParse({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });

    if (!credentials.success) {
      setError(credentials.error.issues[0]?.message ?? "Enter a valid email and password.");
      return;
    }

    submitting.current = true;
    setLoading(true);
    setError("");
    setVerificationEmail("");

    let redirecting = false;
    try {
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signInWithPassword(
        credentials.data,
      );

      if (authError) {
        const message = authError.message.toLowerCase();
        if (
          authError.code === "email_not_confirmed" ||
          message.includes("email not confirmed")
        ) {
          setVerificationEmail(credentials.data.email);
          setError("Confirm your email address before signing in.");
          return;
        }
        setError(
          message.includes("invalid login credentials")
            ? "The email or password is incorrect. Check your details and try again."
            : authError.message,
        );
        return;
      }
      if (!data.user) {
        setError("Sign-in was not completed. Please try again.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, is_active")
        .eq("id", data.user.id)
        .single();

      if (profileError || !profile || !["super_admin", "student"].includes(profile.role)) {
        await supabase.auth.signOut();
        setError(
          "We couldn't verify your account permissions. Please contact your administrator.",
        );
        return;
      }
      if (!profile.is_active) {
        await supabase.auth.signOut();
        setError("This account is inactive. Contact your administrator for assistance.");
        return;
      }

      redirecting = true;
      window.location.assign(
        profile.role === "super_admin" ? "/admin/dashboard" : "/student/dashboard",
      );
    } catch {
      setError("We couldn't sign you in right now. Check your connection and try again.");
    } finally {
      if (!redirecting) {
        submitting.current = false;
        setLoading(false);
      }
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_480px]">
      <section className="hidden flex-col justify-between bg-[#0b2d5c] p-12 text-white lg:flex">
        <PortalBrandIdentity inverse />
        <div className="max-w-xl">
          <p className="text-sm font-bold uppercase tracking-[.18em] text-[#9bc2fa]">
            {portalBranding.academy.name}
          </p>
          <h1 className="mt-4 text-5xl font-bold leading-tight">Every assessment is a step forward.</h1>
        </div>
        <p className="text-sm text-white/60">
          © {new Date().getFullYear()} {portalBranding.company.name}
        </p>
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <form onSubmit={handleSubmit} className="w-full max-w-sm">
          <PortalBrandIdentity className="mb-8 lg:hidden" />
          <div className="mb-8">
            <p className="text-sm font-bold text-[#1769e0]">Welcome back</p>
            <h2 className="mt-2 text-3xl font-bold">Sign in to your account</h2>
          </div>
          {error && (
            <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
              {verificationEmail && (
                <Link
                  href={`/verify-email?email=${encodeURIComponent(verificationEmail)}`}
                  className="mt-2 block font-semibold underline underline-offset-2"
                >
                  Resend verification email
                </Link>
              )}
            </div>
          )}
          <label htmlFor="email" className="block text-sm font-semibold">Email address</label>
          <div className="mt-2 flex rounded-lg border border-[#cbd6e3] focus-within:border-[#1769e0] focus-within:ring-2 focus-within:ring-[#1769e0]/10">
            <Mail className="ml-3 mt-3 text-[#8290a3]" size={18} />
            <input id="email" name="email" type="email" autoComplete="email" required disabled={loading} className="w-full rounded-lg px-3 py-3 outline-none disabled:opacity-60" placeholder="name@gmail.com" />
          </div>
          <label htmlFor="password" className="mt-5 block text-sm font-semibold">Password</label>
          <div className="mt-2 flex rounded-lg border border-[#cbd6e3] focus-within:border-[#1769e0] focus-within:ring-2 focus-within:ring-[#1769e0]/10">
            <LockKeyhole className="ml-3 mt-3 text-[#8290a3]" size={18} />
            <input id="password" name="password" type="password" autoComplete="current-password" required disabled={loading} className="w-full rounded-lg px-3 py-3 outline-none disabled:opacity-60" placeholder="Enter password" />
          </div>
          <button type="submit" disabled={loading} className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#1769e0] px-4 py-3.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? (
              <>
                <LoaderCircle className="animate-spin" size={17} />
                Signing in...
              </>
            ) : (
              "Sign in"
            )}
          </button>
          <p className="mt-6 text-center text-sm text-[#66778b]">New student? <Link href="/register" className="font-bold text-[#1769e0]">Create an account</Link></p>
        </form>
      </section>
    </main>
  );
}
