"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LoaderCircle, MailCheck, RefreshCw } from "lucide-react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { getEmailVerificationCallbackUrl } from "@/lib/auth/email-verification";

const COOLDOWN_SECONDS = 60;

const emailSchema = z.email().max(254);

export function VerifyEmailPanel({
  email: initialEmail,
  recovery = false,
}: {
  email: string;
  recovery?: boolean;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    if (!cooldownUntil) return;
    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setSecondsRemaining(remaining);
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  async function resendEmail() {
    if (loading || secondsRemaining > 0) return;
    const parsedEmail = emailSchema.safeParse(email.trim());
    if (!parsedEmail.success) {
      setMessage("Enter a valid email address to request a new verification email.");
      setMessageType("error");
      return;
    }
    setLoading(true);
    setMessage("");
    setMessageType("");
    const until = Date.now() + COOLDOWN_SECONDS * 1000;
    setCooldownUntil(until);
    setSecondsRemaining(COOLDOWN_SECONDS);

    const emailRedirectTo = getEmailVerificationCallbackUrl();
    if (!emailRedirectTo) {
      setMessage(
        "Email verification is not configured. Please contact the portal administrator.",
      );
      setMessageType("error");
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: parsedEmail.data.toLowerCase(),
        options: { emailRedirectTo },
      });
      if (error) {
        setMessage(
          "We couldn't resend the verification email. Wait for the cooldown and try again.",
        );
        setMessageType("error");
        return;
      }
      setMessage(
        "If this address has a pending registration, a new verification email is on its way. Check your Inbox and Spam folder.",
      );
      setMessageType("success");
    } catch {
      setMessage("A network error prevented the request. Please try again after the cooldown.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  const changeEmailHref = `/register?changeEmail=1&email=${encodeURIComponent(email)}`;

  return (
    <main className="grid min-h-screen place-items-center bg-[#FAFAFA] px-5 py-10">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(10,31,68,.07)] sm:p-10">
        <Link href="/" className="flex items-center justify-center gap-2 text-sm font-bold text-[#0A1F44]">
          <span className="grid size-9 place-items-center rounded-xl bg-[#0A1F44] text-white">
            <MailCheck size={19} />
          </span>
          SynSphere-SynKode
        </Link>

        <span className="mx-auto mt-8 grid size-16 place-items-center rounded-2xl bg-blue-50 text-[#3B82F6]">
          <MailCheck size={32} />
        </span>
        <p className="mt-6 text-center text-xs font-bold uppercase tracking-[.16em] text-[#3B82F6]">
          {recovery ? "Email verification" : "One last step"}
        </p>
        <h1 className="mt-2 text-center text-2xl font-bold text-[#0A1F44] sm:text-3xl">
          {recovery ? "Link expired or already used" : "Verify your email address"}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-6 text-slate-600">
          {recovery
            ? "This verification link may be expired, invalid, or already used. If it was already used, you can sign in. Otherwise, request a new confirmation link below."
            : "We sent a confirmation link to the email address below. Open the email and follow its link to activate your student account."}
        </p>

        {recovery ? (
          <label className="mt-6 block text-left text-sm font-semibold text-slate-700">
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-blue-100"
            />
          </label>
        ) : (
          <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-4 text-center">
            <p className="text-xs font-medium text-slate-500">Registered email</p>
            <p className="mt-1 break-all text-base font-semibold text-[#0A1F44]">
              {email}
            </p>
          </div>
        )}

        {!recovery && (
          <p className="mt-5 text-center text-sm leading-6 text-slate-600">
            Check your <strong>Inbox</strong> and <strong>Spam/Junk</strong> folder.
            The confirmation link may expire or can only be used once.
          </p>
        )}

        {message && (
          <div
            role={messageType === "error" ? "alert" : "status"}
            aria-live={messageType === "error" ? "assertive" : "polite"}
            className={`mt-5 rounded-lg border px-4 py-3 text-sm ${
              messageType === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {message}
          </div>
        )}

        <button
          type="button"
          onClick={resendEmail}
          disabled={loading || secondsRemaining > 0}
          aria-live="polite"
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <LoaderCircle className="animate-spin" size={17} aria-hidden="true" />
              Sending verification email...
            </>
          ) : secondsRemaining > 0 ? (
            <>
              <RefreshCw size={16} aria-hidden="true" />
              Resend available in {secondsRemaining}s
            </>
          ) : (
            <>
              <RefreshCw size={16} aria-hidden="true" />
              Resend Verification Email
            </>
          )}
        </button>

        <Link
          href={recovery ? "/register" : changeEmailHref}
          className="mt-4 block rounded-lg px-3 py-2 text-center text-sm font-semibold text-[#0A1F44] underline decoration-slate-300 underline-offset-4 hover:text-[#3B82F6]"
        >
          {recovery ? "Return to registration" : "Change Email"}
        </Link>
        {recovery && (
          <Link
            href="/login"
            className="mt-2 block rounded-lg px-3 py-2 text-center text-sm font-semibold text-[#3B82F6] hover:underline"
          >
            Sign in if your email was already verified
          </Link>
        )}
        <p className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-400">
          Your password and other sensitive details are not stored on this page.
        </p>
      </section>
    </main>
  );
}
