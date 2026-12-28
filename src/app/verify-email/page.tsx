import Link from "next/link";
import { MailCheck } from "lucide-react";
import { z } from "zod";
import { VerifyEmailPanel } from "./verify-email-panel";

const emailSchema = z.email().max(254);

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const parsedEmail = emailSchema.safeParse(rawEmail ?? "");

  if (!parsedEmail.success) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#FAFAFA] px-5 py-10">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm sm:p-10">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-blue-50 text-[#3B82F6]">
            <MailCheck size={28} />
          </span>
          <p className="mt-5 text-sm font-bold text-[#3B82F6]">Email verification</p>
          <h1 className="mt-2 text-2xl font-bold text-[#0A1F44]">
            Registration details are missing
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Return to registration to create your student account or request a
            new verification message.
          </p>
          <Link
            href="/register"
            className="mt-6 inline-flex rounded-lg bg-[#3B82F6] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-600"
          >
            Return to registration
          </Link>
        </section>
      </main>
    );
  }

  return <VerifyEmailPanel email={parsedEmail.data} />;
}
