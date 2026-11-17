/** Canonical origin used by Google OAuth start and callback redirects. */
export function getAuthAppOrigin(): string {
  const isPreview =
    process.env.VERCEL_ENV === "preview" ||
    process.env.NEXT_PUBLIC_DEPLOYMENT_ENV === "preview";
  if (process.env.NODE_ENV === "production" && !isPreview) {
    return "https://www.kejetiaonlinemall.com";
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL || "https://www.kejetiaonlinemall.com";
  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "https://www.kejetiaonlinemall.com";
    }
    return parsed.origin;
  } catch {
    return "https://www.kejetiaonlinemall.com";
  }
}
