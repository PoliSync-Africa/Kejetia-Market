/** Canonical origin used by Google OAuth start and callback redirects. */
export function getAuthAppOrigin(): string {
  const renderBranch = process.env.RENDER_GIT_BRANCH;
  const isRenderProduction = renderBranch === "main";
  const isVercelProduction = process.env.VERCEL_ENV === "production";
  const explicitlyProduction =
    process.env.DEPLOYMENT_ENV === "production" ||
    process.env.NEXT_PUBLIC_DEPLOYMENT_ENV === "production";

  // Only force the public canonical domain for deployments explicitly identified
  // as production. Render PR/feature services run with NODE_ENV=production too.
  if (
    process.env.NODE_ENV === "production" &&
    (isRenderProduction || isVercelProduction || explicitlyProduction)
  ) {
    return "https://www.kejetiaonlinemall.com";
  }

  // On non-main Render branches, prefer the service's own URL so OAuth redirects
  // stay on the staging/PR deployment instead of leaking users into production.
  const configured =
    (renderBranch && renderBranch !== "main"
      ? process.env.RENDER_EXTERNAL_URL || process.env.NEXT_PUBLIC_APP_URL
      : process.env.NEXT_PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL) ||
    "https://www.kejetiaonlinemall.com";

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
