export const DEFAULT_AD_TEMPLATES = [
  { id: "hero-sale", name: "Hero Sale", description: "High-impact flash sales, Black Friday and major offers.", enabled: true, isDefault: true, version: 1 },
  { id: "brand-spotlight", name: "Brand Spotlight", description: "Premium brand campaigns, collections and new arrivals.", enabled: true, isDefault: false, version: 1 },
  { id: "seasonal-event", name: "Seasonal & Event", description: "Seasonal campaigns and approved special events.", enabled: true, isDefault: false, version: 1 }
] as const;
