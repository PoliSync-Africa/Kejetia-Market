export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  previousPrice?: number;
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

export const products: Product[] = [
  {
    id: "p1",
    name: "Wireless headphones with deep bass",
    category: "Electronics",
    price: 349,
    previousPrice: 449,
    rating: 4.8,
    reviews: 128,
    badge: "Great deal",
    image: "https://images.unsplash.com/photo-1508636571-6e6c0a8a5f5a?auto=format&fit=crop&w=800&q=85",
    seller: "SoundHouse"
  },
  {
    id: "p2",
    name: "Everyday classic leather sneakers",
    category: "Fashion",
    price: 285,
    previousPrice: 360,
    rating: 4.7,
    reviews: 86,
    badge: "Popular",
    image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=85",
    seller: "Accra Streetwear"
  },
  {
    id: "p3",
    name: "Minimal ceramic home coffee set",
    category: "Home & living",
    price: 195,
    rating: 4.6,
    reviews: 42,
    image: "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=800&q=85",
    seller: "The Home Edit"
  },
  {
    id: "p4",
    name: "Smart fitness watch with silicone strap",
    category: "Electronics",
    price: 520,
    previousPrice: 650,
    rating: 4.5,
    reviews: 203,
    badge: "Save 20%",
    image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=85",
    seller: "TechPoint GH"
  },
  {
    id: "p5",
    name: "Structured everyday shoulder bag",
    category: "Fashion",
    price: 240,
    rating: 4.8,
    reviews: 67,
    image: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=800&q=85",
    seller: "Mabel Accessories"
  },
  {
    id: "p6",
    name: "Portable Bluetooth speaker",
    category: "Electronics",
    price: 299,
    previousPrice: 380,
    rating: 4.6,
    reviews: 91,
    badge: "Top rated",
    image: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=800&q=85",
    seller: "SoundHouse"
  },
  {
    id: "p7",
    name: "Modern table lamp for warm interiors",
    category: "Home & living",
    price: 220,
    rating: 4.4,
    reviews: 35,
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=85",
    seller: "The Home Edit"
  },
  {
    id: "p8",
    name: "Daily skincare essentials set",
    category: "Beauty",
    price: 175,
    previousPrice: 210,
    rating: 4.7,
    reviews: 114,
    image: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=85",
    seller: "Glow Market"
  }
  ,
  {
    id: "demo-discount-46",
    name: "Demo: Premium kitchen blender",
    category: "Appliances",
    price: 540,
    previousPrice: 1000,
    rating: 4.7,
    reviews: 18,
    badge: "Demo · 46% off",
    image: "https://images.unsplash.com/photo-1570222094114-d054a817e56b?auto=format&fit=crop&w=800&q=85",
    seller: "Kejetia Demo Store"
  },
  {
    id: "demo-discount-25",
    name: "Demo: Wireless headphones",
    category: "Electronics",
    price: 450,
    previousPrice: 600,
    rating: 4.6,
    reviews: 24,
    badge: "Demo · 25% off",
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=85",
    seller: "Kejetia Demo Store"
  },
  {
    id: "demo-discount-15",
    name: "Demo: Everyday backpack",
    category: "Fashion",
    price: 255,
    previousPrice: 300,
    rating: 4.5,
    reviews: 13,
    badge: "Demo · 15% off",
    image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=85",
    seller: "Kejetia Demo Store"
  },
  {
    id: "demo-discount-30",
    name: "Demo: Desk lamp",
    category: "Home & living",
    price: 210,
    previousPrice: 300,
    rating: 4.4,
    reviews: 9,
    badge: "Demo · 30% off",
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=85",
    seller: "Kejetia Demo Store"
  }
];