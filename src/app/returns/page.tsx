import { redirect } from "next/navigation";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  alternates: { canonical: new URL("/returns", getPublicSiteUrl()).toString() },
};

export const metadata: Metadata = {
  alternates: { canonical: new URL("/returns", getPublicSiteUrl()).toString() },
};

export default function LegacyReturnsPage() {
  redirect("/legal/returns");
}
