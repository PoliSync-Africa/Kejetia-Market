/**
 * Curated, category-specific product photography shared by desktop and mobile.
 * Use getCategoryPhotography for legacy labels so older names resolve to the
 * same canonical category image rather than an undefined/mismatched photo.
 */
import { normalizeMarketplaceCategory } from "@/lib/category-taxonomy.mjs";
export type CategoryPhotography = { src: string; alt: string };

export const categoryPhotography: Record<string, CategoryPhotography> = {
  "Electronics": { src: "https://images.unsplash.com/photo-1498049794561-7780e7231661", alt: "Consumer electronics including headphones and devices" },
  "Phones & tablets": { src: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9", alt: "Smartphone product photography" },
  "Fashion": { src: "https://images.unsplash.com/photo-1542291026-7eec264c27ff", alt: "Fashion footwear product photography" },
  "Home & living": { src: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc", alt: "Living room sofa product photography" },
  "Computing": { src: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853", alt: "Laptop computer product photography" },
  "Beauty": { src: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b", alt: "Beauty and skincare product photography" },
  "Groceries": { src: "https://images.unsplash.com/photo-1542838132-92c53300491e", alt: "Fresh groceries product photography" },
  "Appliances": { src: "https://images.unsplash.com/photo-1574269909862-7e1d70bb8078", alt: "Home appliance product photography" },
  "Sports & outdoors": { src: "https://images.unsplash.com/photo-1517963879433-6ad2b056d712", alt: "Fitness and sports equipment product photography" },
  "Toys & games": { src: "https://images.unsplash.com/photo-1599623560574-39d485900c95", alt: "Children’s toys and games product photography" },
  "Baby & kids": { src: "https://images.unsplash.com/photo-1519689680058-324335c77eba", alt: "Baby and children's products photography" },
  "Automotive": { src: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7", alt: "Automotive product photography" },
  "Books & stationery": { src: "https://images.unsplash.com/photo-1544947950-fa07a98d237f", alt: "Books and stationery product photography" },
  "Health & wellness": { src: "https://images.unsplash.com/photo-1607613009820-a29f7bb81c04", alt: "Health and wellness product bottles photography" },
  "Pet supplies": { src: "https://images.unsplash.com/photo-1589924691995-400dc9ecc119", alt: "Pet food and supplies product photography" },
  "Office supplies": { src: "https://images.unsplash.com/photo-1455390582262-044cdead277a", alt: "Pens, notebooks and office stationery product photography" },
  "Jewelry & watches": { src: "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338", alt: "Jewelry and watches product photography" },
  "Furniture": { src: "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85", alt: "Bedroom furniture product photography" },
  "Garden & outdoors": { src: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b", alt: "Garden and outdoor supplies photography" },
  "Food & drinks": { src: "https://images.unsplash.com/photo-1547592180-85f173990554", alt: "Food and drinks product photography" },
  "Tools & hardware": { src: "https://images.unsplash.com/photo-1504148455328-c376907d081c", alt: "Hand tools and hardware product photography" },
  "Other": { src: "https://images.unsplash.com/photo-1441986300917-64674bd600d8", alt: "Assorted products in a retail shop" }
};

const fallbackPhotography: CategoryPhotography = {
  src: "https://images.unsplash.com/photo-1441986300917-64674bd600d8",
  alt: "Products displayed in a retail shop"
};

export function getCategoryPhotography(categoryName: string): CategoryPhotography {
  const canonical = normalizeMarketplaceCategory(categoryName);
  return (canonical && categoryPhotography[canonical]) || fallbackPhotography;
}
