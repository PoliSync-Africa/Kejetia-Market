"import type { Metadata } from \"next\";
import Link from \"next/link\";
import { notFound } from \"next/navigation\";
import { ObjectId } from \"mongodb\";
import { getDatabase } from \"@/lib/mongodb\";
import { getPublicSiteUrl } from \"@/lib/site-url\";
import JobApplicationForm from \"../JobApplicationForm\";

export const dynamic = \"force-dynamic\";
export const revalidate = 0;

type PublicJob = {
  _id: ObjectId;
  title: string;
  employerName?: string;
  location?: string;
  employmentType?: string;
  workplaceArrangement?: string;
  description?: string;
  skills?: string[];
  qualifications?: string;
  experience?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryDisclosure?: string;
  applicationMethods?: string[];
  applicationEmail?: string;
  applicationPhone?: string;
  applicationUrl?: string;
  publishedAt?: Date | string;
  expiresAt: Date | string;
};

async function getPublicJob(id: string): Promise<PublicJob | null> {
  if (!/^[a-f0-9]{24}$/i.test(id) || !ObjectId.isValid(id) || !process.env.MONGODB_URI) return null;
  try {
    const db = await getDatabase();
    const now = new Date();
    const job = await db.collection(\"job_vacancies\").findOne({
      _id: new ObjectId(id),
      status: \"published\",
      paymentStatus: \"verified\",
      expiresAt: { $gt: now },
      title: { $type: \"string\", $regex: /\\S/ },
    }, {
      projection: {
        title: 1, employerName: 1, location: 1, employmentType: 1, workplaceArrangement: 1,
        description: 1, skills: 1, qualifications: 1, experience: 1, salaryMin: 1, salaryMax: 1,
        salaryDisclosure: 1, applicationMethods: 1, applicationEmail: 1, applicationPhone: 1,
        applicationUrl: 1, publishedAt: 1, expiresAt: 1,
      },
    });
    return job as PublicJob | null;
  } catch (error) {
    console.error(\"[seo:job-page] Failed to load public vacancy\", error instanceof Error ? error.name : \"unknown error\");
    return null;
  }
}

function asDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function displayDate(value?: Date | string | null): string {
  const date = asDate(value);
  return date ? new Intl.DateTimeFormat(\"en-GH\", { dateStyle: \"long\" }).format(date) : \"Not specified\";
}

function cleanText(value: unknown): string {
  return typeof value === \"string\" ? value.trim() : \"\";
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const job = await getPublicJob(id);
  if (!job) {
    return { title: \"Job vacancy unavailable\", robots: { index: false, follow: true } };
  }
  const siteUrl = getPublicSiteUrl();
  const title = `${cleanText(job.title)} in ${cleanText(job.location) || \"Ghana\"}`;
  const description = [cleanText(job.employerName), cleanText(job.location), cleanText(job.employmentType).replaceAll(\"-\", \" \"), cleanText(job.description).slice(0, 145)]
    .filter(Boolean).join(\" · \").slice(0, 300);
  const canonical = new URL(`/jobs/${encodeURIComponent(id)}`, siteUrl);
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
    openGraph: { title, description, url: canonical, siteName: \"Kejetia Online Mall\", type: \"article\" },
    twitter: { card: \"summary\", title, description },
  };
}

export default async function PublicJobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await getPublicJob(id);
  if (!job) notFound();

  const siteUrl = getPublicSiteUrl();
  const canonical = new URL(`/jobs/${encodeURIComponent(id)}`, siteUrl).toString();
  const title = cleanText(job.title);
  const employer = cleanText(job.employerName) || \"Employer in Ghana\";
  const location = cleanText(job.location) || \"Ghana\";
  const methods = Array.isArray(job.applicationMethods) ? job.applicationMethods : [];
  const postedAt = asDate(job.publishedAt);
  const expiresAt = asDate(job.expiresAt);
  const salaryIsPublic = [\"disclosed\", \"range\"].includes(String(job.salaryDisclosure || \"\"));
  const structuredData = {
    \"@context\": \"https://schema.org\",
    \"@type\": \"JobPosting\",
    title,
    description: cleanText(job.description) || title,
    datePosted: postedAt?.toISOString(),
    validThrough: expiresAt?.toISOString(),
    employmentType: cleanText(job.employmentType).toUpperCase().replaceAll(\"-\", \"_\") || undefined,
    hiringOrganization: { \"@type\": \"Organization\", name: employer },
    jobLocation: { \"@type\": \"Place\", address: { \"@type\": \"PostalAddress\", addressLocality: location, addressCountry: \"GH\" } },
    ...(cleanText(job.workplaceArrangement).toLowerCase() === \"remote\" ? { jobLocationType: \"TELECOMMUTE\", applicantLocationRequirements: { \"@type\": \"Country\", name: \"Ghana\" } } : {}),
    ...(salaryIsPublic && (typeof job.salaryMin === \"number\" || typeof job.salaryMax === \"number\") ? {
      baseSalary: {
        \"@type\": \"MonetaryAmount\",
        currency: \"GHS\",
        value: {
          \"@type\": \"QuantitativeValue\",
          ...(typeof job.salaryMin === \"number\" ? { minValue: job.salaryMin } : {}),
          ...(typeof job.salaryMax === \"number\" ? { maxValue: job.salaryMax } : {}),
          unitText: \"MONTH\",
        },
      },
    } : {}),
    url: canonical,
  };
  const jsonLd = JSON.stringify(structuredData).replace(/</g, \"\\\\u003c\");

  return (
    <main className=\"jobs-public-detail\" style={{ maxWidth: 960, margin: \"0 auto\", padding: \"32px 20px 64px\", color: \"#172033\" }}>
      <script type=\"application/ld+json\" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <p style={{ marginBottom: 20 }}><Link href=\"/jobs\" style={{ color: \"#B94D0B\", fontWeight: 700, textDecoration: \"none\" }}>← Back to Jobs in Ghana</Link></p>
      <article style={{ background: \"#fff\", border: \"1px solid #E2E8F0\", borderRadius: 18, padding: \"clamp(22px, 4vw, 40px)\", boxShadow: \"0 8px 28px rgba(15, 23, 42, .06)\" }}>
        <p style={{ color: \"#B94D0B\", fontSize: 12, fontWeight: 800, letterSpacing: \".12em\", textTransform: \"uppercase\" }}>Kejetia Jobs &amp; Careers</p>
        <h1 style={{ fontSize: \"clamp(28px, 4vw, 42px)\", lineHeight: 1.12, margin: \"10px 0 12px\", color: \"#172033\" }}>{title}</h1>
        <p style={{ fontSize: 18, fontWeight: 700, margin: \"0 0 6px\" }}>{employer}</p>
        <p style={{ color: \"#475569\", margin: \"0 0 22px\" }}>{location} · {cleanText(job.employmentType).replaceAll(\"-\", \" \" ) || \"Opportunity\"}{job.workplaceArrangement ? ` · ${cleanText(job.workplaceArrangement).replaceAll(\"-\", \" \" )}` : \"\"}</p>
        <div style={{ display: \"flex\", flexWrap: \"wrap\", gap: 10, marginBottom: 24 }}>
          <span style={{ borderRadius: 999, background: \"#FFF1E8\", color: \"#9A3412\", padding: \"8px 12px\", fontSize: 13, fontWeight: 700 }}>Published {displayDate(job.publishedAt)}</span>
          <span style={{ borderRadius: 999, background: \"#F1F5F9\", color: \"#334155\", padding: \"8px 12px\", fontSize: 13, fontWeight: 700 }}>Closes {displayDate(job.expiresAt)}</span>
          {salaryIsPublic && (typeof job.salaryMin === \"number\" || typeof job.salaryMax === \"number\") && <span style={{ borderRadius: 999, background: \"#ECFDF5\", color: \"#166534\", padding: \"8px 12px\", fontSize: 13, fontWeight: 700 }}>{typeof job.salaryMin === \"number\" ? `GH₵${job.salaryMin.toLocaleString(\"en-GH\")}` : \"\"}{typeof job.salaryMin === \"number\" && typeof job.salaryMax === \"number\" ? \"–\" : \"\"}{typeof job.salaryMax === \"number\" ? `GH₵${job.salaryMax.toLocaleString(\"en-GH\")}` : \"\"} / month</span>}
        </div>
        <section style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: 21, marginBottom: 10 }}>Job description</h2>
          <p style={{ whiteSpace: \"pre-line\", lineHeight: 1.8 }}>{cleanText(job.description) || \"Contact the employer for further information about this opportunity.\"}</p>
        </section>
        {Array.isArray(job.skills) && job.skills.length > 0 && <section style={{ marginTop: 24 }}><h2 style={{ fontSize: 21, marginBottom: 10 }}>Skills</h2><ul>{job.skills.filter((skill): skill is string => typeof skill === \"string\" && Boolean(skill.trim())).map(skill => <li key={skill}>{skill}</li>)}</ul></section>}
        {cleanText(job.qualifications) && <section style={{ marginTop: 24 }}><h2 style={{ fontSize: 21, marginBottom: 10 }}>Qualifications</h2><p style={{ whiteSpace: \"pre-line\", lineHeight: 1.8 }}>{cleanText(job.qualifications)}</p></section>}
        {cleanText(job.experience) && <section style={{ marginTop: 24 }}><h2 style={{ fontSize: 21, marginBottom: 10 }}>Experience</h2><p style={{ whiteSpace: \"pre-line\", lineHeight: 1.8 }}>{cleanText(job.experience)}</p></section>}
        <section id=\"apply\" style={{ marginTop: 32, paddingTop: 24, borderTop: \"1px solid #E2E8F0\" }}>
          <h2 style={{ fontSize: 21, marginBottom: 14 }}>How to apply</h2>
          {methods.includes(\"kejetia\") && <JobApplicationForm vacancyId={id} />}
          {methods.includes(\"direct\") && (cleanText(job.applicationEmail) || cleanText(job.applicationPhone)) && <div style={{ display: \"flex\", flexWrap: \"wrap\", gap: 12, marginTop: 12 }}>
            {cleanText(job.applicationEmail) && <a href={`mailto:${cleanText(job.applicationEmail)}`} style={{ color: \"#9A3412\", fontWeight: 700 }}>Email employer</a>}
            {cleanText(job.applicationPhone) && <a href={`tel:${cleanText(job.applicationPhone)}`} style={{ color: \"#9A3412\", fontWeight: 700 }}>Call employer</a>}
          </div>}
          {methods.includes(\"external\") && /^https:\/\//i.test(cleanText(job.applicationUrl)) && <p style={{ marginTop: 12 }}><a href={cleanText(job.applicationUrl)} target=\"_blank\" rel=\"noopener noreferrer\" style={{ display: \"inline-flex\", background: \"#F36F21\", color: \"#fff\", padding: \"12px 18px\", borderRadius: 10, fontWeight: 800, textDecoration: \"none\" }}>Apply on employer website ↗</a></p>}
          {!methods.some(method => [\"kejetia\", \"direct\", \"external\"].includes(method)) && <p>Application instructions are not available for this vacancy.</p>}
        </section>
      </article>
      <p style={{ marginTop: 20, color: \"#64748B\", fontSize: 13 }}>Vacancies are indexed only while published, payment-verified and within their closing date. <Link href=\"/jobs\" style={{ color: \"#9A3412\", fontWeight: 700 }}>Explore more jobs in Ghana</Link>.</p>
    </main>
  );
}
