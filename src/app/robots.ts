import type { MetadataRoute } from "next";

const siteUrl = "https://kejetiaonlinemall.com";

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
          "/orders",
          "/seller/dashboard",
        ],
      },
    ],
    host: siteUrl,
  };
}
