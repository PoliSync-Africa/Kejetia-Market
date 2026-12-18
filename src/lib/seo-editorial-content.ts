export type EditorialSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

export type EditorialArticle = {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  readingMinutes: number;
  category: string;
  intro: string;
  sections: EditorialSection[];
  relatedLinks: Array<{ href: string; label: string }>;
};

export const editorialArticles: EditorialArticle[] = [
  {
    slug: "safe-online-shopping-in-ghana-checklist",
    title: "Safe Online Shopping in Ghana: A Practical Buyer Checklist",
    description: "Use this practical checklist to review a listing, confirm a vendor, agree on price and delivery, and reduce risk when buying online in Ghana.",
    publishedAt: "2026-12-18",
    readingMinutes: 5,
    category: "Buyer safety",
    intro: "Online marketplaces make it easier to discover products, but a listing alone cannot guarantee a product's condition, availability or the reliability of the person selling it. Use these checks before committing to a purchase.",
    sections: [
      { heading: "1. Read the listing carefully", paragraphs: ["Check the exact product name, model, size, condition, specifications and photos. If a detail could affect your decision, ask the vendor to confirm it in writing. Be cautious if the description is vague or the images do not match the item being offered."] },
      { heading: "2. Confirm the vendor and the item", bullets: ["Ask whether the exact item is still available.", "Request current photos or a demonstration for higher-value or condition-sensitive goods.", "Check that the vendor's name and contact details are consistent across the conversation and payment instructions.", "For expensive items, consider an in-person inspection or a safe collection arrangement where practical."] },
      { heading: "3. Agree on the full cost before paying", paragraphs: ["Confirm the final price, delivery or collection arrangements, any transport or handling charges, payment method, timing and what happens if the item is not as described. Do not assume a displayed price includes delivery or that every vendor offers delivery to your location."] },
      { heading: "4. Protect your money and accounts", bullets: ["Never share a password, one-time code, mobile-money PIN or card security code.", "Do not rely only on a screenshot or a payment alert forwarded by someone else; check your own payment account.", "Be wary of urgent pressure, unexplained extra fees, or a request to send money to a different recipient without a clear reason.", "Keep receipts, listing links and messages in case you need to explain what was agreed."] },
      { heading: "5. Understand what the marketplace does", paragraphs: ["On Kejetia Online Mall, ordinary open-marketplace listings help buyers discover products and contact vendors directly. Buyers and vendors arrange direct-sale payment and fulfilment themselves. Kejetia cannot reverse a direct payment it did not process, so confirm the details and choose a payment and collection method carefully."] },
      { heading: "A final check before you commit", paragraphs: ["Pause if the item, seller, price or payment instructions remain unclear. It is reasonable to ask questions or walk away when the answers do not give you confidence."] }
    ],
    relatedLinks: [
      { href: "/buyer-safety", label: "Read Kejetia's buyer-safety guidance" },
      { href: "/shopping-in-ghana", label: "Explore the Ghana shopping guide" },
      { href: "/products", label: "Browse current public listings" }
    ]
  },
  {
    slug: "how-to-compare-mobile-phones-online-in-ghana",
    title: "How to Compare Mobile Phones Online in Ghana",
    description: "Compare phone model, storage, condition, warranty, seller details and total cost before arranging a purchase from an online vendor in Ghana.",
    publishedAt: "2026-12-18",
    readingMinutes: 5,
    category: "Phones and technology",
    intro: "Two phones with similar names can have different storage, network compatibility, condition or warranty terms. A careful comparison helps you ask better questions before arranging a purchase.",
    sections: [
      { heading: "Start with the exact model", paragraphs: ["Write down the full model name or model number, storage capacity and RAM where relevant. Check the manufacturer's specifications for the version you want. Similar model names may refer to different generations or regional variants."] },
      { heading: "Compare condition honestly", bullets: ["For a new phone, ask whether the box is sealed and whether the seller provides a valid receipt or warranty documentation.", "For a used or refurbished phone, ask about battery health where available, screen condition, repairs, water damage and included accessories.", "Ask whether the phone is network-unlocked and compatible with the network you use.", "Request clear photos of the actual device rather than relying only on stock images."] },
      { heading: "Look beyond the headline price", paragraphs: ["Compare the full amount you will pay, including any delivery or collection costs, accessories and stated service charges. A lower advertised price may not represent the same model, condition or warranty as another listing. Confirm the final price directly with the vendor before paying."] },
      { heading: "Questions to ask the vendor", bullets: ["Is this the exact model and storage capacity shown in the listing?", "Has the device been repaired or refurbished?", "What is included in the box or package?", "Can I inspect and test the device before completing the purchase?", "What receipt, warranty or return terms apply, if any?", "What payment, delivery or collection arrangements do you offer?"] },
      { heading: "Arrange the transaction carefully", paragraphs: ["For a high-value phone, inspect the device and verify its key functions before handing over money where practical. Never share your mobile-money PIN or one-time code. Keep the listing link and written confirmation of the model, condition, price and any promises made by the vendor."] }
    ],
    relatedLinks: [
      { href: "/products", label: "Browse current public listings" },
      { href: "/buyer-safety", label: "Review buyer-safety checks" },
      { href: "/shopping-in-ghana", label: "Read the online shopping guide" }
    ]
  },
  {
    slug: "buying-fashion-online-in-ghana",
    title: "Buying Fashion Online in Ghana: Sizes, Quality and Delivery",
    description: "A practical guide to checking clothing sizes, materials, real product photos, final price and delivery terms before buying fashion online in Ghana.",
    publishedAt: "2026-12-18",
    readingMinutes: 4,
    category: "Fashion",
    intro: "Buying clothing, shoes and accessories online is easier when you confirm measurements and product details before paying. Sizes and quality can vary by brand, style and seller.",
    sections: [
      { heading: "Check measurements instead of guessing a size", paragraphs: ["Ask for a size chart and compare it with a garment or pair of shoes that already fits you. Confirm whether measurements are in centimetres or another unit, and whether the chart refers to body measurements or the item itself. Do not assume every brand uses the same sizing."] },
      { heading: "Ask for accurate product details", bullets: ["Confirm the material, colour, fit, pattern and any important design details.", "Ask whether the photos show the exact item or a representative sample.", "For shoes, confirm the size system and whether the fit runs small or large, if the vendor knows.", "Ask about visible defects, alterations or differences between product photos and the item available."] },
      { heading: "Confirm stock, price and delivery", paragraphs: ["Ask whether your exact size and colour are available now. Confirm the final price, delivery fee, expected timing, collection option and what happens if the delivered item differs from the agreed description. Do not treat a listing as a guarantee that a size remains in stock."] },
      { heading: "Keep a record of the agreement", paragraphs: ["Save the listing and messages confirming size, colour, quantity, price and delivery arrangements. Before paying, review the buyer-safety guidance and avoid sending money when essential details remain uncertain."] }
    ],
    relatedLinks: [
      { href: "/products", label: "Browse current public listings" },
      { href: "/buyer-safety", label: "Read buyer-safety guidance" }
    ]
  },
  {
    slug: "how-small-businesses-can-sell-online-in-ghana",
    title: "How Small Businesses Can Start Selling Online in Ghana",
    description: "A step-by-step checklist for Ghanaian businesses preparing accurate listings, product photos, vendor contact details and fulfilment arrangements.",
    publishedAt: "2026-12-18",
    readingMinutes: 6,
    category: "For vendors",
    intro: "A useful online listing answers the questions a customer would ask before visiting a shop or contacting a business. Start with accurate information and a repeatable process rather than trying to list everything at once.",
    sections: [
      { heading: "1. Prepare the business basics", bullets: ["Choose a clear shop name and a working contact channel.", "Decide which products you can reliably supply and how stock will be checked.", "Prepare accurate prices, product specifications and any important limitations.", "Define how customers can collect items or request delivery, including areas served and charges."] },
      { heading: "2. Create useful listings", paragraphs: ["Use a specific title that identifies the item, model or type. Write descriptions in plain language and include details that help customers compare options. Use clear photos of the actual product where possible, and disclose condition, defects, size, material, quantity or other relevant attributes."] },
      { heading: "3. Make customer contact easier", paragraphs: ["Respond to questions promptly and consistently. Confirm stock, final price, payment method, delivery or collection, and any applicable warranty or return terms before accepting a commitment. Keep written records of the agreement and update listings when availability changes."] },
      { heading: "4. Build trust through accuracy", bullets: ["Do not claim a product is original, certified or guaranteed unless you can support the claim.", "Do not use fake reviews, misleading discounts or photos that conceal material defects.", "Never ask a customer for a password, one-time code or mobile-money PIN.", "Explain delays or stock changes early and politely."] },
      { heading: "5. Review platform requirements", paragraphs: ["If you plan to list through Kejetia Online Mall, review the current vendor onboarding, eligibility, verification and listing-approval requirements before applying. Platform access and listing approval are separate from any individual sale. Check the current subscription terms in the official vendor flow before paying."] }
    ],
    relatedLinks: [
      { href: "/seller-guide", label: "Read the vendor guide" },
      { href: "/seller-policies", label: "Review vendor policies" },
      { href: "/seller/onboarding", label: "Start vendor onboarding" },
      { href: "/advertise", label: "Explore advertising options" }
    ]
  },
  {
    slug: "questions-to-ask-before-paying-an-online-vendor",
    title: "Questions to Ask Before Paying an Online Vendor",
    description: "Use these practical questions to confirm a product, seller, total price, payment recipient and fulfilment plan before sending money to an online vendor.",
    publishedAt: "2026-12-18",
    readingMinutes: 4,
    category: "Buyer safety",
    intro: "A short conversation before payment can uncover missing details and reduce misunderstandings. Ask clear questions and keep the answers in a message you can refer to later.",
    sections: [
      { heading: "Questions about the product", bullets: ["Is this exact item available now?", "Does it match the model, size, condition and photos in the listing?", "Are there defects, repairs, missing accessories or other limitations?", "Can you share current photos or arrange an inspection where practical?"] },
      { heading: "Questions about the total cost", bullets: ["What is the final price for the quantity I want?", "Is delivery included? If not, what is the charge?", "Are there any other mandatory fees?", "Will the price change based on location, size, colour or another option?"] },
      { heading: "Questions about payment and fulfilment", bullets: ["Who is the payment recipient, and does the account match the vendor I contacted?", "When and how will delivery or collection happen?", "What evidence or receipt will confirm the transaction?", "What happens if the item is unavailable or materially different from what we agreed?"] },
      { heading: "Warning signs to take seriously", paragraphs: ["Pause if a vendor avoids basic questions, changes payment details without explanation, pressures you to pay immediately or asks for confidential credentials. Never share a password, one-time verification code or mobile-money PIN. Check your own account for payment confirmation rather than trusting a screenshot."] },
      { heading: "Keep the marketplace model in mind", paragraphs: ["For ordinary Kejetia Online Mall listings, the buyer and vendor arrange the sale directly. The platform helps people discover listings and contact vendors; it does not guarantee a vendor's stock or reverse a direct payment it did not process. Read the platform's buyer-safety guidance before deciding how to proceed."] }
    ],
    relatedLinks: [
      { href: "/buyer-safety", label: "Read buyer-safety guidance" },
      { href: "/shopping-in-ghana", label: "Explore the Ghana shopping guide" },
      { href: "/products", label: "Browse current public listings" }
    ]
  }
];
