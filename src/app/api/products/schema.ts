export const PRODUCT_STATUS = ["draft", "active", "archived", "rejected"] as const;

export type ProductStatus = (typeof PRODUCT_STATUS)[number];

export type ProductDocument = {
  name: string;
  slug: string;
  description: string;
  category: string;
  price: number;
  currency: string;
  images: string[];
  stock: number;
  status: ProductStatus;
  sellerId: string;
  sellerName: string;
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
};
