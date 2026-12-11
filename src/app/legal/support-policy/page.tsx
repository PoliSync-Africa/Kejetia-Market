import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./SupportPolicyClient";

export const metadata: Metadata = {
  title: "Legal Contracts and Customer Support Policy | Kejetia Online Mall",
  description: "Review Kejetia Online Mall legal contracts, support procedures and customer assistance policy.",
  alternates: { canonical: new URL("/legal/support-policy", getPublicSiteUrl()).toString() },
};

export default function Page() {
  return <ClientPage />;
}
