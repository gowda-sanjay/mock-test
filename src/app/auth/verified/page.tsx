import Link from "next/link";
import Image from "next/image";
import { CheckCircle2 } from "lucide-react";
import { VerifyEmailPanel } from "@/app/verify-email/verify-email-panel";
import { portalBranding } from "@/lib/branding";

export default async function EmailVerifiedPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const verified = rawStatus === "success";

  if (!verified) {
    return <VerifyEmailPanel email="" recovery />;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#FAFAFA] px-5 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-[0_8px_30px_rgba(10,31,68,.07)] sm:p-10">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-[#0A1F44]">
          <Image
            src={portalBranding.academy.logoPath}
            alt=""
            width={40}
            height={40}
            className="size-10 object-contain"
          />
          SynSphere-SynKode
        </Link>
        <span className="mx-auto mt-8 grid size-16 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
          <CheckCircle2 size={34} />
        </span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[.16em] text-[#3B82F6]">
          Account verification
        </p>
        <h1 className="mt-2 text-2xl font-bold text-[#0A1F44] sm:text-3xl">
          Email verified
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Your email address has been confirmed. Your student account is ready;
          sign in to continue.
        </p>
        <Link
          href="/login"
          className="mt-7 inline-flex w-full items-center justify-center rounded-lg bg-[#3B82F6] px-5 py-3 text-sm font-bold text-white hover:bg-blue-600"
        >
          Sign in
        </Link>
      </section>
    </main>
  );
}
