import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./legal/LegalPageClient.tsx";

export const metadata: Metadata = {
  title: "Terms, Agreements and Platform Policies | Kejetia Online Mall",
  description: "Read Kejetia Online Mall terms, buyer and vendor agreements, privacy, security, advertising and platform policies.",
  alternates: { canonical: new URL("/legal", getPublicSiteUrl()).toString() },
};

export default function Page() {
  return <ClientPage />;
}
