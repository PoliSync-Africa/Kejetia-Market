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

export const categories = [
  { name: "Phones & tablets", icon: "smartphone", color: "lavender" },
  { name: "Fashion", icon: "shirt", color: "rose" },
  { name: "Home & living", icon: "lamp", color: "sand" },
  { name: "Computing", icon: "laptop", color: "sky" },
  { name: "Beauty", icon: "sparkles", color: "peach" },
  { name: "Groceries", icon: "shopping-basket", color: "mint" },
  { name: "Appliances", icon: "refrigerator", color: "sky" },
  { name: "Sports & outdoors", icon: "bike", color: "sand" },
  { name: "Baby & kids", icon: "baby", color: "rose" },
  { name: "Automotive", icon: "car", color: "sky" },
  { name: "Books & stationery", icon: "book", color: "sand" },
  { name: "Health & wellness", icon: "health-beauty", color: "mint" },
  { name: "Pet supplies", icon: "pet-supplies", color: "peach" },
  { name: "Office supplies", icon: "office-supplies", color: "lavender" },
  { name: "Jewelry & watches", icon: "jewelry-watches", color: "rose" },
  { name: "Furniture", icon: "furniture", color: "sand" },
  { name: "Garden & outdoors", icon: "garden-outdoors", color: "mint" },
  { name: "Food & drinks", icon: "food-drinks", color: "peach" }
];

export const products: Product[] = []; 
