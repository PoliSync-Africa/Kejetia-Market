export type VendorListingDisplayInput = {
  shopName?: unknown;
  displayName?: unknown;
  personalName?: unknown;
  firstName?: unknown;
  surname?: unknown;
  shopPhone?: unknown;
  personalPhone?: unknown;
  shopWhatsapp?: unknown;
  personalWhatsapp?: unknown;
  shopRegion?: unknown;
  shopTown?: unknown;
  listingRegion?: unknown;
  listingTown?: unknown;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Resolve public listing contact details without merging Call and WhatsApp by default. */
export function resolveVendorListingDisplay(input: VendorListingDisplayInput) {
  const personalName = text(input.displayName) ||
    text(input.personalName) ||
    [text(input.firstName), text(input.surname)].filter(Boolean).join(" ");
  const sellerName = text(input.shopName) || personalName || "Kejetia member";
  const phone = text(input.shopPhone) || text(input.personalPhone);
  // Deliberately do not fall back to phone: blank WhatsApp means calls only.
  const whatsappPhone = text(input.shopWhatsapp) || text(input.personalWhatsapp);
  const region = text(input.shopRegion) || text(input.listingRegion);
  const town = text(input.shopTown) || text(input.listingTown);
  return {
    sellerName,
    phone,
    whatsappPhone,
    region,
    town,
    location: [town, region].filter(Boolean).join(", "),
  };
}
