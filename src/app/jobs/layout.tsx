import type { Metadata } from "next";
import { getPublicSiteUrl } from "@/lib/site-url";

const siteUrl = getPublicSiteUrl();
const title = "Free Job Postings and Job-Seeker Profiles in Ghana | Search Jobs";
const description = "Search jobs across Ghana, create a free job-seeker profile, or publish free job vacancies on Kejetia Online Mall. Explore roles by location, salary, employment type and work arrangement.";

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
