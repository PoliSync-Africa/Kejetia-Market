/**
 * Canonical public origin used by robots.txt and sitemap.xml.
 * Configure NEXT_PUBLIC_APP_URL for preview deployments; production defaults
 * to the Kejetia Market public domain.
 */
export function getPublicSiteUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL || "https://kejetiaonlinemall.com";
  try {
    const parsed = new URL(configuredUrl);
    if (parsed.protocol !== "https:" && process.env.NODE_ENV === "production") {
      return "https://kejetiaonlinemall.com";
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "https://kejetiaonlinemall.com";
    }
    return parsed.origin;
  } catch {
    return "https://kejetiaonlinemall.com";
  }
}
