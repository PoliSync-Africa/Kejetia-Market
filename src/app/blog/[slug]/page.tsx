import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { editorialArticles } from "@/lib/seo-editorial-content";
import { getPublicSiteUrl } from "@/lib/site-url";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return editorialArticles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = editorialArticles.find((item) => item.slug === slug);
  if (!article) return { title: "Guide not found" };
  const canonical = new URL(`/blog/${article.slug}`, getPublicSiteUrl()).toString();
  return {
    title: article.title,
    description: article.description,
    alternates: { canonical },
    openGraph: {
      title: article.title,
      description: article.description,
      url: canonical,
      siteName: "Kejetia Online Mall",
      type: "article",
      publishedTime: new Date(article.publishedAt).toISOString(),
      images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
    },
    twitter: { card: "summary_large_image", title: article.title, description: article.description, images: [new URL("/og-image.png", getPublicSiteUrl()).toString()] },
  };
}

export default async function BlogArticlePage({ params }: Props) {
  const { slug } = await params;
  const article = editorialArticles.find((item) => item.slug === slug);
  if (!article) notFound();
  const siteUrl = getPublicSiteUrl();
  const canonical = new URL(`/blog/${article.slug}`, siteUrl).toString();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    datePublished: new Date(article.publishedAt).toISOString(),
    dateModified: new Date(article.publishedAt).toISOString(),
    author: { "@type": "Organization", name: "Kejetia Online Mall", url: siteUrl },
    publisher: { "@type": "Organization", name: "Kejetia Online Mall", url: siteUrl, logo: { "@type": "ImageObject", url: new URL("/kejetia-logo-square-512.png", siteUrl).toString() } },
    mainEntityOfPage: canonical,
    inLanguage: "en-GH",
  };
  return (
    <main className="container editorial-article">
      <nav aria-label="Breadcrumb"><Link href="/blog">Guides</Link> / {article.category}</nav>
      <article>
        <header>
          <p>{article.category} · {article.readingMinutes} min read</p>
          <h1>{article.title}</h1>
          <p>{article.intro}</p>
          <p><time dateTime={article.publishedAt}>{new Date(article.publishedAt + "T12:00:00Z").toLocaleDateString("en-GH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</time></p>
        </header>
        <div>
          {article.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
            </section>
          ))}
        </div>
        <aside aria-label="Related resources">
          <h2>Related resources</h2>
          <ul>{article.relatedLinks.map((link) => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}</ul>
        </aside>
      </article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
    </main>
  );
}
