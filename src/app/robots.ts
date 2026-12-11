import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "../lib/site-url";

const siteUrl = getPublicSiteUrl();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/workspace",
          "/super-admin",
          "/admin",
          "/account",
          "/checkout",
          "/orders",\n          "/direct-deals",\n          "/seller/direct-deals",
          "/seller/dashboard",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
