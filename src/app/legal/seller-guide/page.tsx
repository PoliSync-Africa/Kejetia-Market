import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./legal/seller-guide/SellerGuideClient.tsx";

export const metadata: Metadata = {
  title: "Official Vendor Guide & Safety Standards | Kejetia Online Mall",
  description: "Read the Kejetia Online Mall vendor guide, listing standards, seller responsibilities and public marketplace safety requirements.",
  alternates: { canonical: new URL("/legal/seller-guide", getPublicSiteUrl()).toString() },
};

export default function Page() {
  return <ClientPage />;
}
