import { MARKETPLACE_CATEGORY_NAMES } from "@/lib/category-taxonomy.mjs";

export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  previousPrice?: number;
  brand?: string;
  rating: number;
  reviews: number;
  badge?: string;
  image: string;
  seller: string;
};

const categoryPresentation: Record<string, { icon: string; color: string }> = {
  "Electronics": { icon: "laptop", color: "sky" },
  "Phones & tablets": { icon: "smartphone", color: "lavender" },
  "Fashion": { icon: "shirt", color: "rose" },
  "Home & living": { icon: "lamp", color: "sand" },
  "Computing": { icon: "laptop", color: "sky" },
  "Beauty": { icon: "sparkles", color: "peach" },
  "Groceries": { icon: "shopping-basket", color: "mint" },
  "Appliances": { icon: "refrigerator", color: "sky" },
  "Sports & outdoors": { icon: "bike", color: "sand" },
  "Baby & kids": { icon: "baby", color: "rose" },
  "Toys & games": { icon: "baby", color: "peach" },
  "Automotive": { icon: "car", color: "sky" },
  "Books & stationery": { icon: "book", color: "sand" },
  "Health & wellness": { icon: "health-beauty", color: "mint" },
  "Pet supplies": { icon: "pet-supplies", color: "peach" },
  "Office supplies": { icon: "office-supplies", color: "lavender" },
  "Jewelry & watches": { icon: "jewelry-watches", color: "rose" },
  "Furniture": { icon: "furniture", color: "sand" },
  "Garden & outdoors": { icon: "garden-outdoors", color: "mint" },
  "Tools & hardware": { icon: "building", color: "sand" },
  "Food & drinks": { icon: "food-drinks", color: "peach" },
  "Other": { icon: "shopping-basket", color: "sand" }
};

export const categories = MARKETPLACE_CATEGORY_NAMES.map((name) => ({
  name,
  ...(categoryPresentation[name] || { icon: "shopping-basket", color: "sand" })
}));
