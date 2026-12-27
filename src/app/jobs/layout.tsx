import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

const siteUrl = getPublicSiteUrl();
const title = "Jobs in Ghana | Find Jobs on Kejetia Online Mall";
const description = "Find jobs in Ghana on Kejetia Online Mall. Explore vacancies by location, salary, employment type and work arrangement, or create a free job-seeker profile.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: new URL("/jobs", siteUrl) },
  openGraph: {
    title,
    description,
    url: new URL("/jobs", siteUrl),
    siteName: "Kejetia Online Mall",
    type: "website",
  },
  twitter: {
    card: "summary",
    title,
    description,
  },
};

export default function JobsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
