export const dynamic = "force-static";

const manifest = {
  entries: [
    {
      "@context": "https://agenticresourcediscovery.org/context/v1",
      identifier: "urn:air:kejetiaonlinemall.com:resource:public-marketplace",
      displayName: "Kejetia Market public marketplace",
      type: "text/html",
      url: "https://kejetiaonlinemall.com/",
      description: "Public marketplace homepage for discovering products and independent sellers.",
      representativeQueries: [
        "Discover products available on Kejetia Market",
        "Find independent sellers and local stores on Kejetia Market",
        "Browse public marketplace categories and offers"
      ],
      tags: ["marketplace", "products", "sellers", "Ghana"]
    },
    {
      "@context": "https://agenticresourcediscovery.org/context/v1",
      identifier: "urn:air:kejetiaonlinemall.com:resource:public-guidance",
      displayName: "Kejetia Market public usage guidance",
      type: "text/markdown",
      url: "https://kejetiaonlinemall.com/llms.txt",
      description: "Public guidance for AI systems using Kejetia Market pages.",
      representativeQueries: [
        "What public information may an AI assistant use from Kejetia Market?",
        "Where can I find public Kejetia Market pages?"
      ],
      tags: ["guidance", "public-information"]
    }
  ]
} as const;

export function GET() {
  return Response.json(manifest, {
    headers: {
      "Content-Type": "application/ard+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
