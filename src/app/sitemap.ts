import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "../lib/site-url";

const publicRoutes = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/advertise", changeFrequency: "weekly", priority: 0.7 },
  { path: "/advertiser-legal", changeFrequency: "monthly", priority: 0.3 },
  { path: "/cookies", changeFrequency: "yearly", priority: 0.2 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal", changeFrequency: "monthly", priority: 0.5 },
  { path: "/legal/returns", changeFrequency: "monthly", priority: 0.4 },
  { path: "/legal/seller-guide", changeFrequency: "monthly", priority: 0.4 },
  { path: "/legal/support-policy", changeFrequency: "monthly", priority: 0.3 },
  { path: "/policies", changeFrequency: "monthly", priority: 0.4 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/returns", changeFrequency: "monthly", priority: 0.4 },
  { path: "/seller-guide", changeFrequency: "monthly", priority: 0.6 },
  { path: "/seller-policies", changeFrequency: "monthly", priority: 0.5 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
] satisfies Array<{
  path: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
}>;

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getPublicSiteUrl();

  return publicRoutes.map(({ path, changeFrequency, priority }) => ({
    url: new URL(path, siteUrl).toString(),
    changeFrequency,
    priority,
  }));
}
