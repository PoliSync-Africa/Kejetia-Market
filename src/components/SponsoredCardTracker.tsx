"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { trackAdvertisingEvent } from "@/lib/analytics-client";

function analyticsConsentGiven() {
  try { return JSON.parse(window.localStorage.getItem("kejetia-cookie-preferences") || "null")?.analytics === true; }
  catch { return false; }
}

/**
 * Counts a view and a tap for a sponsored product card, with the same rules as
 * other paid placements: only for shoppers who allowed measurement, and a view
 * only once at least half the card is on screen.
 */
export default function SponsoredCardTracker({ campaignId, children }: { campaignId: string; children: ReactNode }) {
  const wrapper = useRef<HTMLDivElement | null>(null);
  const viewSent = useRef(false);
  const clickSent = useRef(false);

  useEffect(() => {
    const card = wrapper.current?.firstElementChild;
    if (!card || viewSent.current || typeof IntersectionObserver === "undefined") return;
    let visible = false;
    const record = () => {
      if (!visible || viewSent.current || !analyticsConsentGiven()) return;
      viewSent.current = true;
      void trackAdvertisingEvent(campaignId, "impression");
      observer.disconnect();
    };
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5);
      record();
    }, { threshold: [0.5] });
    window.addEventListener("kejetia-cookie-preferences-updated", record);
    observer.observe(card);
    return () => { observer.disconnect(); window.removeEventListener("kejetia-cookie-preferences-updated", record); };
  }, [campaignId]);

  return <div
    ref={wrapper}
    className="kj-sponsored-card-wrap"
    onClickCapture={() => {
      if (clickSent.current || !analyticsConsentGiven()) return;
      clickSent.current = true;
      void trackAdvertisingEvent(campaignId, "click");
    }}
  >{children}</div>;
}
