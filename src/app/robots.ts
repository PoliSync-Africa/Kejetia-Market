import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "../lib/site-url";

const siteUrl = getPublicSiteUrl();

// Keep public discovery available to search and AI-search crawlers while
// excluding authenticated, administrative, order, and API surfaces.
const privatePaths = [
  "/api/",
  "/workspace",
  "/super-admin",
  "/admin",
  "/account",
  "/checkout",
  "/orders",
  "/direct-deals",
  "/seller/direct-deals",
  "/seller",
  "/seller/dashboard",
];

const publicVendorPaths = ["/", "/seller/onboarding", "/seller-guide", "/seller-policies"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: publicVendorPaths,
        disallow: [
          "/api/",
          "/workspace",
          "/super-admin",
          "/admin",
          "/account",
          "/checkout",
          "/orders",
          "/direct-deals",
          "/seller/direct-deals",
          "/seller",
          "/seller/dashboard",
        ],
      },
      // Search crawlers are distinct from model-training crawlers. Explicitly
      // allow public vendor pages in each named search-crawler group: user-agent
      // specific groups do not inherit the wildcard group's allow rules.
      {
        userAgent: "OAI-SearchBot",
        allow: publicVendorPaths,
        disallow: privatePaths,
      },
      {
        userAgent: "GPTBot",
        disallow: "/",
      },
      {
        userAgent: "Claude-SearchBot",
        allow: publicVendorPaths,
        disallow: privatePaths,
      },
      {
        userAgent: "ClaudeBot",
        disallow: "/",
      },
      {
        userAgent: "PerplexityBot",
        allow: publicVendorPaths,
        disallow: privatePaths,
      },
      {
        userAgent: "Googlebot",
        allow: publicVendorPaths,
        disallow: privatePaths,
      },
      {
        userAgent: "bingbot",
        allow: publicVendorPaths,
        disallow: privatePaths,
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
