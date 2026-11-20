/**
 * Accept campaign images only when they are owned by the current advertiser and
 * served from the configured public R2 origin. Arbitrary remote URLs and data URLs
 * are not accepted for new uploads, preventing external tracking and base64 DB bloat.
 */
export function validateCampaignCreativeUrl(value: string, userId: string): string | null {
  const configuredPublicUrl = process.env.R2_PUBLIC_URL;
  if (!configuredPublicUrl || typeof value !== "string" || !value || value.length > 2048) return null;

  try {
    const base = new URL(configuredPublicUrl);
    const candidate = new URL(value);
    if (base.protocol !== "https:" || candidate.protocol !== "https:" || candidate.origin !== base.origin) return null;
    if (candidate.search || candidate.hash || !/\.(?:webp|jpg|gif)$/i.test(candidate.pathname)) return null;

    const basePath = base.pathname.replace(/\/+$/, "");
    const expectedPrefix = `${basePath}/campaigns/${encodeURIComponent(userId)}/`;
    if (!candidate.pathname.startsWith(expectedPrefix)) return null;

    return candidate.toString();
  } catch {
    return null;
  }
}
