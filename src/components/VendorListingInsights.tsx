"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Eye, MessageCircle, Phone, TrendingUp } from "lucide-react";

type ListingLeads = {
  note: string;
  periods: Record<"7d" | "30d" | "90d", {
    views: number;
    callClicks: number;
    whatsappClicks: number;
    messageClicks: number;
    totalContactClicks: number;
  }>;
};

export default function VendorListingInsights({ enabled = true, id = "vendor-listing-insights-title" }: { enabled?: boolean; id?: string }) {
  const [data, setData] = useState<ListingLeads | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setFailed(false);
    fetch("/api/seller/analytics/leads", { cache: "no-store" })
      .then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error("Listing insights unavailable");
        return result as { leads?: ListingLeads };
      })
      .then(result => {
        if (active && result.leads?.periods?.["30d"]) setData(result.leads);
        else if (active) setFailed(true);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [enabled]);

  return (
    <section className="dashboard-card" aria-labelledby={id}>
      <div className="card-heading">
        <BarChart3 aria-hidden="true" />
        <div>
          <h2 id={id}>Consented views &amp; contacts</h2>
          <p>Listing activity for the last 30 days. Only visitors who consent to analytics are counted.</p>
        </div>
      </div>
      {data ? (
        <>
          <div className="form-grid">
            <article className="loading-card"><Eye aria-hidden="true" /><small>Listing views</small><h3>{data.periods["30d"].views.toLocaleString("en-GH")}</h3></article>
            <article className="loading-card"><Phone aria-hidden="true" /><small>Call clicks</small><h3>{data.periods["30d"].callClicks.toLocaleString("en-GH")}</h3></article>
            <article className="loading-card"><MessageCircle aria-hidden="true" /><small>WhatsApp taps</small><h3>{data.periods["30d"].whatsappClicks.toLocaleString("en-GH")}</h3></article>
            <article className="loading-card"><MessageCircle aria-hidden="true" /><small>Message enquiries</small><h3>{data.periods["30d"].messageClicks.toLocaleString("en-GH")}</h3></article>
          </div>
          <p className="form-message" role="note">{data.note}</p>
        </>
      ) : failed ? (
        <p className="muted" role="status">Listing insights are temporarily unavailable. Your listings and messages are unaffected.</p>
      ) : (
        <p className="muted" role="status">Loading consented listing activity…</p>
      )}
      <Link href="/seller/analytics" className="button button-soft"><TrendingUp size={16} /> View listing performance</Link>
    </section>
  );
}
