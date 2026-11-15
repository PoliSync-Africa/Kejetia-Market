const CANONICAL_PRODUCTION_ORIGIN = "https://kejetiaonlinemall.com";

/**
 * Public origin for metadata, robots.txt, and sitemap.xml.
 *
 * Production deployments use the customer-facing domain, even if an internal
 * Render hostname was accidentally supplied as NEXT_PUBLIC_APP_URL. Local
 * development and explicitly marked preview deployments may use a configured
 * origin so preview links remain useful.
 */
export function getPublicSiteUrl(): string {
  const isExplicitPreview =
    process.env.VERCEL_ENV === "preview" ||
    process.env.NEXT_PUBLIC_DEPLOYMENT_ENV === "preview";

  if (process.env.NODE_ENV === "production" && !isExplicitPreview) {
    return CANONICAL_PRODUCTION_ORIGIN;
  }

  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL || CANONICAL_PRODUCTION_ORIGIN;
  try {
    const parsed = new URL(configuredUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return CANONICAL_PRODUCTION_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return CANONICAL_PRODUCTION_ORIGIN;
  }
}
