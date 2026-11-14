const manifest = {
  entries: [
    {
      "@context": "https://agenticresourcediscovery.org/context/v1",
      identifier: "urn:air:kejetiaonlinemall.com:website:marketplace",
      displayName: "Kejetia Market Online Shopping Mall",
      description: "Public online marketplace for discovering products from independent sellers, local stores, and trusted brands, with a focus on Ghana.",
      type: "text/html",
      url: "https://kejetiaonlinemall.com/",
      representativeQueries: [
        "What products can I browse on Kejetia Market?",
        "How can a business start selling on Kejetia Market?",
        "Where can I find public information about Kejetia Market and its marketplace?"
      ],
      tags: ["ecommerce", "marketplace", "shopping", "Ghana"]
    }
  ]
};

export function GET() {
  return new Response(JSON.stringify(manifest, null, 2) + "\n", {
    status: 200,
    headers: {
      "Content-Type": "application/ard+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
