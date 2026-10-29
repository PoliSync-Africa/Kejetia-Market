import type { Metadata } from "next";

type PublicProfile = {
  id: string;
  displayName: string;
  profilePhotoUrl: string | null;
  accountType: "buyer" | "seller";
  businessType: string | null;
};

type ProfileResponse = { profile?: PublicProfile };

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://kejetiaonlinemall.com").replace(/\/$/, "");
const brand = "Kejetia Market Online Shopping Mall";

async function getPublicProfile(id: string): Promise<PublicProfile | null> {
  try {
    const response = await fetch(
      `${siteUrl}/api/profiles/${encodeURIComponent(id)}`,
      { cache: "no-store", headers: { accept: "application/json" } }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as ProfileResponse;
    return data.profile ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }
): Promise<Metadata> {
  const { id } = await params;
  const profile = await getPublicProfile(id);
  const canonicalUrl = `${siteUrl}/profile/${encodeURIComponent(id)}`;
  const title = profile
    ? `${profile.displayName} | ${brand}`
    : `Public profile | ${brand}`;
  const description = profile
    ? `View ${profile.displayName}'s ${profile.accountType === "seller" ? "seller" : "buyer"} profile on ${brand}.${profile.accountType === "seller" && profile.businessType ? ` Business type: ${profile.businessType}.` : ""}`
    : `Discover members and businesses on ${brand}.`;
  const imageUrl = profile?.profilePhotoUrl || `${siteUrl}/og-image.png`;
  const image = { url: imageUrl, alt: profile ? `${profile.displayName} profile photo` : `${brand} official preview` };

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      type: "profile",
      url: canonicalUrl,
      siteName: brand,
      title,
      description,
      images: [{ ...image, width: 1200, height: 630 }]
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl]
    },
    robots: profile ? { index: true, follow: true } : { index: false, follow: false }
  };
}

export default function PublicProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
