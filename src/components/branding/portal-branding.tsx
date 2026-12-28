import Link from "next/link";
import Image from "next/image";
import { Mail, MapPin, Phone } from "lucide-react";
import { portalBranding } from "@/lib/branding";

const externalLinkProps = {
  target: "_blank",
  rel: "noopener noreferrer",
};

export function PortalBrandIdentity({
  inverse = false,
  className = "",
}: {
  inverse?: boolean;
  className?: string;
}) {
  const primaryText = inverse ? "text-white" : "text-[#0A1F44]";
  const secondaryText = inverse ? "text-blue-100/80" : "text-slate-500";
  const linkText = inverse
    ? "text-cyan-200 hover:text-white"
    : "text-[#2563eb] hover:text-[#0A1F44]";

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <Image
        src={portalBranding.academy.logoPath}
        alt=""
        width={48}
        height={48}
        className="size-12 shrink-0 object-contain"
      />
      <div className="min-w-0">
        <Link
          href="/"
          className={`block truncate text-sm font-bold tracking-tight ${primaryText}`}
        >
          {portalBranding.portalName}
        </Link>
        <p className={`text-xs ${secondaryText}`}>
          Powered by{" "}
          <a
            href={portalBranding.company.website}
            {...externalLinkProps}
            className={`font-semibold ${linkText}`}
          >
            {portalBranding.company.name}
          </a>
        </p>
        <p className={`text-xs ${secondaryText}`}>
          Operated under{" "}
          <a
            href={portalBranding.academy.website}
            {...externalLinkProps}
            className={`font-semibold ${linkText}`}
          >
            {portalBranding.academy.name}
          </a>
        </p>
      </div>
    </div>
  );
}

export function PortalBrandBanner() {
  return (
    <section className="mb-7 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0A1F44] to-[#123b70] p-5 text-white sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-200">
            {portalBranding.academy.name}
          </p>
          <h2 className="mt-2 text-xl font-bold sm:text-2xl">
            Assess. Analyze. Achieve.
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100/80">
            {portalBranding.portalName} is powered by{" "}
            <a
              href={portalBranding.company.website}
              {...externalLinkProps}
              className="font-semibold text-white underline decoration-cyan-300 underline-offset-4 hover:text-cyan-100"
            >
              {portalBranding.company.name}
            </a>{" "}
            and operated under{" "}
            <a
              href={portalBranding.academy.website}
              {...externalLinkProps}
              className="font-semibold text-white underline decoration-cyan-300 underline-offset-4 hover:text-cyan-100"
            >
              {portalBranding.academy.name}
            </a>
            .
          </p>
        </div>
        <Image
          src={portalBranding.academy.logoPath}
          alt=""
          width={56}
          height={56}
          className="hidden size-14 shrink-0 object-contain sm:block"
        />
      </div>
    </section>
  );
}

export function PortalFooter() {
  return (
    <footer
      id="about-contact"
      className="border-t border-[#17345f] bg-[#0A1F44] text-white"
    >
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:grid-cols-2 sm:px-7 lg:grid-cols-4 lg:px-9">
        <section>
          <Image
            src={portalBranding.academy.logoPath}
            alt="SynKode Academy"
            width={64}
            height={64}
            className="mb-4 size-16 object-contain"
          />
          <h2 className="text-sm font-bold uppercase tracking-wide text-cyan-200">
            About the portal
          </h2>
          <p className="mt-3 text-sm leading-6 text-blue-100/80">
            {portalBranding.portalName} supports secure assessments and
            performance review. It is powered by {portalBranding.company.name}{" "}
            and operated under {portalBranding.academy.name}.
          </p>
        </section>

        <section>
          <h2 className="text-sm font-bold uppercase tracking-wide text-cyan-200">
            Our organizations
          </h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <a
                href={portalBranding.company.website}
                {...externalLinkProps}
                className="font-semibold text-white hover:text-cyan-200"
              >
                {portalBranding.company.name}
              </a>
              <span className="ml-2 text-xs text-blue-100/60">Company website</span>
            </li>
            <li>
              <a
                href={portalBranding.academy.website}
                {...externalLinkProps}
                className="font-semibold text-white hover:text-cyan-200"
              >
                {portalBranding.academy.name}
              </a>
              <span className="ml-2 text-xs text-blue-100/60">Academy website</span>
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-sm font-bold uppercase tracking-wide text-cyan-200">
            Contact
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-blue-100/80">
            <li>
              <a
                href={`mailto:${portalBranding.contact.hrEmail}`}
                className="inline-flex items-center gap-2 hover:text-white"
              >
                <Mail size={15} aria-hidden="true" />
                {portalBranding.contact.hrEmail}
              </a>
            </li>
            <li>
              <a
                href={`mailto:${portalBranding.contact.generalEmail}`}
                className="inline-flex items-center gap-2 hover:text-white"
              >
                <Mail size={15} aria-hidden="true" />
                {portalBranding.contact.generalEmail}
              </a>
            </li>
            <li>
              <a
                href={portalBranding.contact.phoneHref}
                className="inline-flex items-center gap-2 hover:text-white"
              >
                <Phone size={15} aria-hidden="true" />
                {portalBranding.contact.phoneDisplay}
              </a>
            </li>
            <li>
              <a
                href={portalBranding.contact.mapsUrl}
                {...externalLinkProps}
                className="inline-flex items-start gap-2 hover:text-white"
              >
                <MapPin size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span>{portalBranding.contact.address}</span>
              </a>
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-sm font-bold uppercase tracking-wide text-cyan-200">
            {portalBranding.company.name}
          </h2>
          <p className="mt-3 text-sm leading-6 text-blue-100/80">
            Delivering technology-enabled assessment experiences through{" "}
            {portalBranding.academy.name}.
          </p>
        </section>
      </div>
      <div className="border-t border-white/10 px-5 py-4 text-center text-xs text-blue-100/60">
        © {new Date().getFullYear()} {portalBranding.company.name}. All rights reserved.
      </div>
    </footer>
  );
}
