import Link from "next/link";
import { z } from "zod";
import { RegistrationForm } from "./registration-form";
import { PortalBrandIdentity } from "@/components/branding/portal-branding";
import { portalBranding } from "@/lib/branding";

const emailSchema = z.email().max(254);

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[]; changeEmail?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const parsedEmail = emailSchema.safeParse(rawEmail ?? "");
  const restoreDraft =
    (Array.isArray(params.changeEmail)
      ? params.changeEmail[0]
      : params.changeEmail) === "1";

  return (
    <main className="grid min-h-screen lg:grid-cols-[420px_1fr]">
      <aside className="hidden bg-[#0b2d5c] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <PortalBrandIdentity inverse />
        <div>
          <p className="text-sm font-bold text-[#9bc2fa]">STUDENT REGISTRATION</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight">
            Join your college assessment program.
          </h1>
          <p className="mt-4 text-sm leading-6 text-white/70">
            Create your student account now. College access is verified only
            when you start an assessment.
          </p>
        </div>
        <p className="text-sm text-white/60">
          Powered by {portalBranding.company.name}
        </p>
      </aside>
      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-2xl">
          <PortalBrandIdentity className="mb-8 lg:hidden" />
          <RegistrationForm
            initialEmail={parsedEmail.success ? parsedEmail.data : ""}
            restoreDraft={restoreDraft}
          />
          <p className="mt-6 text-center text-sm text-[#66778b]">
            Already registered?{" "}
            <Link href="/login" className="font-bold text-[#1769e0]">
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
