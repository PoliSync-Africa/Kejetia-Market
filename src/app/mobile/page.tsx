import { permanentRedirect } from "next/navigation";
// The mobile storefront is the homepage itself; this address only forwards old links.
export default function MobileHomePage() {
  permanentRedirect("/");
}
