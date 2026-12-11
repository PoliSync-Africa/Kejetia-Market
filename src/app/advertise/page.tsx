import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";
import ClientPage from "./AdvertiseClient";

export const metadata: Metadata = {
  title: "Advertise on Kejetia Online Mall | Ghana",
  description: "Explore advertising and promotion options for businesses on Kejetia Online Mall in Ghana.",
  alternates: { canonical: new URL("/advertise", getPublicSiteUrl()).toString() },
};

export default function Page() {
  return <ClientPage />;
}
