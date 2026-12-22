import type { Metadata } from "next";
import JobsCareersClient from "./JobsCareersClient";

export const metadata: Metadata = {
  title: "Jobs & Careers in Ghana | Kejetia Online Mall",
  description: "Find jobs, explore candidate profiles with consent, and manage vacancies across Ghana on Kejetia Online Mall.",
  alternates: { canonical: "https://kejetiaonlinemall.com/jobs" },
  robots: { index: true, follow: true },
  openGraph: {
    title: "Jobs & Careers in Ghana | Kejetia Online Mall",
    description: "Find jobs, explore candidates, and manage vacancies across Ghana.",
    url: "https://kejetiaonlinemall.com/jobs",
    type: "website"
  }
};

export default function JobsCareersPage() {
  return <JobsCareersClient />;
}
