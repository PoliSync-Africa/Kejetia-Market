import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "../lib/site-url";

const siteUrl = getPublicSiteUrl();

// Keep public discovery available to search and AI-search crawlers while
// excluding authenticated, administrative, order, and API surfaces.
// Exact private landing pages are crawlable only so their noindex directives
// can remove stale search results. Nested private routes remain disallowed.
const privatePaths = [
  "/api/",
  "/workspace/",
  "/super-admin",
  "/admin",
  "/account",
  "/checkout",
  "/orders",
  "/direct-deals",
  "/seller/",
  "/settings/",
  "/cart/",
];

const publicVendorPaths = ["/", "/seller/onboarding", "/seller-guide", "/seller-policies"];
const noindexLandingPaths = ["/workspace$", "/seller$", "/settings$", "/cart$"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [...publicVendorPaths, ...noindexLandingPaths],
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
      // allow public vendor pages and exact noindex utility pages in each named
      // search-crawler group: user-agent specific groups do not inherit wildcard
      // rules. Nested private paths remain blocked.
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
