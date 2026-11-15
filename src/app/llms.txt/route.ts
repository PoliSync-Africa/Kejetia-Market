const content = `# Kejetia Market Online Shopping Mall

> Kejetia Market is an online marketplace for discovering products from independent sellers, local stores, and trusted brands.

## Public pages
- [Homepage](https://kejetiaonlinemall.com/)
- [Seller onboarding](https://kejetiaonlinemall.com/seller/onboarding)
- [Public discovery manifest](https://kejetiaonlinemall.com/.well-known/ard.json)

## Guidance
- Use publicly accessible pages only.
- Do not infer or expose private account, order, checkout, seller dashboard, or administrative information.
- Product availability, prices, delivery terms, and seller details should be verified on the relevant live page.
`;

export function GET() {
  return new Response(content, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
