import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LayoutGrid } from "lucide-react";
import { categories } from "@/data/products";
export const metadata: Metadata = { title: "Mobile categories", description: "Browse the existing Kejetia marketplace categories and their current listings." };
// Matches the existing category route's normalization, including ampersands.
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export default function MobileCategoriesPage() {
  return <main className="kj-mobile-page"><header><small>KEJETIA ONLINE MALL</small><h1>Categories</h1><p>Browse the marketplace by category.</p></header><ul className="kj-mobile-category-list">{categories.map(category => <li key={category.name}><Link href={`/category/${slugify(category.name)}`}><LayoutGrid size={20} aria-hidden="true"/><span>{category.name}</span><ChevronRight size={16} aria-hidden="true"/></Link></li>)}</ul></main>;
}
