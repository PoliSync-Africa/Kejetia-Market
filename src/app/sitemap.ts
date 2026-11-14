import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

const DEFAULT_SITE_URL = "https://kejetiaonlinemall.com";

const PUBLIC_ROUTES: Array<{ path: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }> = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/signup", changeFrequency: "monthly", priority: 0.5 },
  { path: "/seller", changeFrequency: "weekly", priority: 0.7 },
  { path: "/seller/onboarding", changeFrequency: "monthly", priority: 0.4 },
  { path: "/seller-guide", changeFrequency: "monthly", priority: 0.5 },
  { path: "/seller-policies", changeFrequency: "monthly", priority: 0.4 },
  { path: "/terms", changeFrequency: "monthly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "monthly", priority: 0.3 },
  { path: "/legal", changeFrequency: "monthly", priority: 0.3 },
  { path: "/legal/returns", changeFrequency: "monthly", priority: 0.3 },
  { path: "/returns", changeFrequency: "monthly", priority: 0.4 },
  { path: "/help", changeFrequency: "monthly", priority: 0.4 },
  { path: "/cookies", changeFrequency: "yearly", priority: 0.2 },
  { path: "/policies", changeFrequency: "monthly", priority: 0.3 },
  { path: "/advertiser-legal", changeFrequency: "monthly", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || DEFAULT_SITE_URL;
  let siteUrl = DEFAULT_SITE_URL;
  try {
    const parsed = new URL(configuredUrl);
    if (parsed.protocol === "https:") siteUrl = parsed.origin;
  } catch {
    // Fall back to the canonical production origin if an invalid URL is configured.
  }

  const lastModified = new Date();
  return PUBLIC_ROUTES.map((route) => ({
    url: new URL(route.path, siteUrl).toString(),
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
