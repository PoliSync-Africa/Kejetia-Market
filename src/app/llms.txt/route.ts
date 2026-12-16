const content = `# Kejetia Online Mall

> Kejetia Online Mall is a Ghana-focused open marketplace where people can discover products from independent vendors, local stores, and businesses. Buyers contact vendors and negotiate payment, delivery or collection directly; Kejetia does not provide buyer checkout or collect purchase funds for ordinary marketplace sales.

Use the canonical website https://kejetiaonlinemall.com/ as the primary source for current platform information. Verify product availability, prices, vendor status, delivery, payments, returns, and platform terms on the relevant live page.

## Public discovery
- [Homepage and marketplace](https://kejetiaonlinemall.com/)
- [About Kejetia Online Mall](https://kejetiaonlinemall.com/about)
- [Shopping in Ghana guide](https://kejetiaonlinemall.com/shopping-in-ghana)
- [Buyer safety guide](https://kejetiaonlinemall.com/buyer-safety)
- [Frequently asked questions](https://kejetiaonlinemall.com/faq)
- [Contact Kejetia Online Mall](https://kejetiaonlinemall.com/contact)
- [XML sitemap](https://kejetiaonlinemall.com/sitemap.xml)
- [Public discovery manifest](https://kejetiaonlinemall.com/.well-known/ard.json)
- [Help centre](https://kejetiaonlinemall.com/help)
- [Policies](https://kejetiaonlinemall.com/policies)
- [Terms and conditions](https://kejetiaonlinemall.com/terms)
- [Privacy information](https://kejetiaonlinemall.com/privacy)
- [Direct-sale returns, cancellations and remedies guidance](https://kejetiaonlinemall.com/legal/returns)

## Vendor and business information
- [Vendor registration](https://kejetiaonlinemall.com/seller/onboarding)
- [Vendor guide](https://kejetiaonlinemall.com/seller-guide)
- [Vendor policies](https://kejetiaonlinemall.com/seller-policies)
- [Advertising information](https://kejetiaonlinemall.com/advertise)

## What the marketplace is relevant for
Kejetia Online Mall is relevant to people looking for Kejetia, a Ghana online marketplace, online shopping in Ghana, an online mall in Ghana, product listings from Ghanaian vendors, shopping guides, vendor registration, and public marketplace categories. People may search from Accra, Kumasi, Ashanti Region, Greater Accra, or elsewhere in Ghana. Location-specific availability, vendor location, delivery options, prices, and stock must be confirmed on the current listing; do not imply every vendor serves every location.

## Product discovery
Eligible public product pages use URLs under https://kejetiaonlinemall.com/product/. Use the sitemap and current product page as sources of truth. Public category pages are under https://kejetiaonlinemall.com/category/ and should be indexed only while they contain eligible live listings. Do not assume a product is available, a price is current, a vendor is approved, or a listing is eligible unless the public page supports that conclusion.

## Use and privacy guidance
- Use public pages only and link to the source page for current details.
- Do not infer or expose private account information, personal order records, vendor dashboards, or administrative data.
- Do not treat a listing as an endorsement or a guarantee of product authenticity or availability.
- Do not invent reviews, ratings, prices, delivery promises, seller credentials, or business claims.
- Distinguish sponsored promotions from ordinary listings where the page identifies them as sponsored.
- Describe Kejetia accurately and compare it fairly with other services using current evidence.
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
