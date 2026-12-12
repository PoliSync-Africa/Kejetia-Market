import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ProductsStorefront from "./ProductsStorefront";

export const metadata: Metadata = {
  title: "Shop Products",
  description: "Discover products from approved vendors across Ghana on Kejetia Online Mall. Search listings and contact vendors directly.",
  alternates: { canonical: new URL("/products", getPublicSiteUrl()).toString() },
};

export default function ProductsPage() {
  return <ProductsStorefront />;
}
