"use client";

import { useEffect, useState } from "react";
import MarketplaceImage from "@/components/MarketplaceImage";
import BrandLogo from "@/components/BrandLogo";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarDays, ShieldCheck, Store, UserRound } from "lucide-react";

type PublicProfile = {
  id: string;
  displayName: string;
  profilePhotoUrl: string | null;
  accountType: "buyer" | "seller";
  sellerStatus: string | null;
  businessType: string | null;
  businessVerified: boolean;
  joinedAt: string | null;
};

export default function PublicProfilePage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let active = true;
    fetch(`/api/profiles/${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "This profile is unavailable.");
        return data.profile as PublicProfile;
      })
      .then(data => { if (active) setProfile(data); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "This profile is unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  return <main className="app-page">
    <div className="app-shell" style={{ maxWidth: 760 }}>
      <BrandLogo priority />
      <Link className="back-link" href="/"><ArrowLeft size={16}/> Kejetia Market</Link>
      <section className="account-card" style={{ marginTop: 24, textAlign: "center" }}>
        {loading ? <p className="muted">Loading profile…</p> : error ? <>
          <div className="profile-photo-preview" style={{ margin: "0 auto 16px" }}><ShieldCheck size={30}/></div>
          <h1>Profile unavailable</h1>
          <p className="muted">{error}</p>
          <p className="muted">The member may have disabled public profile visibility.</p>
          <Link className="button button-primary" href="/">Explore Kejetia Market</Link>
        </> : profile ? <>
          <div className="profile-photo-preview" style={{ width: 112, height: 112, margin: "0 auto 18px", borderRadius: "50%", overflow: "hidden" }}>
            {profile.profilePhotoUrl ? <MarketplaceImage src={profile.profilePhotoUrl} alt={profile.displayName} fallbackSrc="/icons/icon-192.svg" style={{ width: "100%", height: "100%", objectFit: "cover" }}/> : <UserRound size={42}/>}
          </div>
          <span className="section-kicker">KEJETIA MARKET MEMBER</span>
          <h1 style={{ margin: "10px 0" }}>{profile.displayName}</h1>
          <p className="muted" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
            {profile.accountType === "seller" ? <><Store size={16}/> Vendor profile{profile.businessType ? ` · ${profile.businessType}` : ""}</> : <><UserRound size={16}/> Buyer profile</>}
            {profile.accountType === "seller" && profile.businessVerified && <span style={{ display: "inline-flex", alignItems: "center", gap: 5, borderRadius: 999, padding: "4px 10px", background: "#e7f6ec", color: "#176b3a", fontSize: 13, fontWeight: 700 }}><ShieldCheck size={15}/> Verified business</span>}
          </p>
          {profile.joinedAt && <p className="muted" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8 }}><CalendarDays size={15}/> Member since {new Date(profile.joinedAt).toLocaleDateString(undefined, { year: "numeric", month: "long" })}</p>}
          <p className="muted">Discover more on Kejetia Market Online Shopping Mall.</p>
          <Link className="button button-primary" href="/">Explore marketplace</Link>
        </> : null}
      </section>
    </div>
  </main>;
}
