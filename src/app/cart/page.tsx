import { redirect } from "next/navigation";

/**
 * Backwards-compatible destination for legacy cart links.
 * New marketplace purchases are arranged directly between buyers and sellers;
 * saved products are managed through the storefront wishlist.
 */
export default function LegacyCartRedirectPage() {
  redirect("/?saved=1");
}
