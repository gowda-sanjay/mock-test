export function getSiteOrigin(): string | null {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configuredUrl) return null;

  try {
    const url = new URL(configuredUrl);
    const isLocalHost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const isLocalDevelopment =
      process.env.NODE_ENV === "development" &&
      isLocalHost &&
      url.protocol === "http:" &&
      url.port === "3000";

    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      return null;
    }

    if (isLocalDevelopment) return url.origin;
    if (url.protocol !== "https:" || (isLocalHost && process.env.NODE_ENV === "production")) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function getEmailVerificationCallbackUrl(): string | null {
  const origin = getSiteOrigin();
  return origin ? new URL("/auth/callback", origin).toString() : null;
}
