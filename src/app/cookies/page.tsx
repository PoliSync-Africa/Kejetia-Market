import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./CookiesClient";

export const metadata: Metadata = {
  title: "Cookie Policy | Kejetia Online Mall",
  description: "Learn how Kejetia Online Mall uses cookies and similar technologies.",
  alternates: { canonical: new URL("/cookies", getPublicSiteUrl()).toString() },
};

export default function Page() {
  return <ClientPage />;
}
