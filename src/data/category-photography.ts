/**
 * Curated, category-specific product photography for the shopping storefront.
 * Keep this map independent of live vendor listings so categories never fall
 * back to unrelated product photos when the catalogue is empty.
 */
export type CategoryPhotography = { src: string; alt: string };

export const categoryPhotography: Record<string, CategoryPhotography> = {
  "Phones & tablets": { src: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9", alt: "Smartphone product photography" },
  "Fashion": { src: "https://images.unsplash.com/photo-1542291026-7eec264c27ff", alt: "Fashion footwear product photography" },
  "Home & living": { src: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc", alt: "Living room sofa product photography" },
  "Computing": { src: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853", alt: "Laptop computer product photography" },
  "Beauty": { src: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b", alt: "Beauty and skincare product photography" },
  "Groceries": { src: "https://images.unsplash.com/photo-1542838132-92c53300491e", alt: "Fresh groceries product photography" },
  "Appliances": { src: "https://images.unsplash.com/photo-1574269909862-7e1d70bb8078", alt: "Home appliance product photography" },
  "Sports & outdoors": { src: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211", alt: "Sports and outdoor equipment photography" },
  "Baby & kids": { src: "https://images.unsplash.com/photo-1519689680058-324335c77eba", alt: "Baby and children's products photography" },
  "Automotive": { src: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7", alt: "Automotive product photography" },
  "Books & stationery": { src: "https://images.unsplash.com/photo-1544947950-fa07a98d237f", alt: "Books and stationery product photography" },
  "Health & wellness": { src: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d", alt: "Health and wellness products photography" },
  "Pet supplies": { src: "https://images.unsplash.com/photo-1450778869180-41d0601e046e", alt: "Pet supplies product photography" },
  "Office supplies": { src: "https://images.unsplash.com/photo-1497366216548-37526070297c", alt: "Office and desk supplies photography" },
  "Jewelry & watches": { src: "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338", alt: "Jewelry product photography" },
  "Furniture": { src: "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85", alt: "Bedroom furniture product photography" },
  "Garden & outdoors": { src: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b", alt: "Garden and outdoor supplies photography" },
  "Food & drinks": { src: "https://images.unsplash.com/photo-1547592180-85f173990554", alt: "Food and drinks product photography" }
};
