const content = `# Kejetia Market Online Shopping Mall

> Kejetia Market is an online marketplace for discovering products from independent sellers, local stores, and trusted brands, with a focus on shoppers and businesses in Ghana.

## Start here
- [Homepage](https://kejetiaonlinemall.com/): Browse the public marketplace and discover products and sellers.
- [Seller onboarding](https://kejetiaonlinemall.com/seller/onboarding): Learn how to start selling on Kejetia Market.
- [Agentic Resource Discovery manifest](https://kejetiaonlinemall.com/.well-known/ard.json): Machine-readable description of this public website.

## Usage guidance
- Use publicly accessible pages only.
- Do not attempt to access private account, checkout, order, seller workspace, or administrative information.
- Treat the live product page as the source of truth for current prices, availability, delivery terms, and seller details.
- Do not infer or fabricate product details, policies, or capabilities that are not stated on the website.
`;

export function GET() {
  return new Response(content, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
