import type { Metadata } from "next";
import Link from "next/link";
import { editorialArticles } from "@/lib/seo-editorial-content";
import { getPublicSiteUrl } from "@/lib/site-url";

const title = "Shopping Guides and Vendor Advice for Ghana";
const description = "Practical guides to safer online shopping, comparing products, contacting vendors and growing a small business online in Ghana.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: new URL("/blog", getPublicSiteUrl()).toString() },
  openGraph: {
    title,
    description,
    url: new URL("/blog", getPublicSiteUrl()).toString(),
    siteName: "Kejetia Online Mall",
    type: "website",
    images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — online marketplace in Ghana" }],
  },
  twitter: { card: "summary_large_image", title, description, images: [new URL("/og-image.png", getPublicSiteUrl()).toString()] },
};

export default function BlogIndexPage() {
  return (
    <main className="container editorial-article">
      <header>
        <p>KEJETIA ONLINE MALL GUIDES</p>
        <h1>Practical shopping guides for Ghana</h1>
        <p>Clear, practical advice for discovering products, asking vendors the right questions and preparing your business to sell online.</p>
      </header>
      <section aria-label="Shopping and vendor guides">
        {editorialArticles.map((article) => (
          <article key={article.slug}>
            <p>{article.category} · {article.readingMinutes} min read</p>
            <h2><Link href={`/blog/${article.slug}`}>{article.title}</Link></h2>
            <p>{article.description}</p>
            <p><Link href={`/blog/${article.slug}`}>Read guide</Link></p>
          </article>
        ))}
      </section>
      <nav aria-label="Related marketplace resources">
        <h2>More Kejetia resources</h2>
        <ul>
          <li><Link href="/buyer-safety">Buyer-safety guidance</Link></li>
          <li><Link href="/shopping-in-ghana">Online shopping in Ghana</Link></li>
          <li><Link href="/seller-guide">Vendor guide</Link></li>
          <li><Link href="/products">Browse current public listings</Link></li>
        </ul>
      </nav>
    </main>
  );
}
