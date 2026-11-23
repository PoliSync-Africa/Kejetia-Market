"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { trackAdvertisingEvent } from "@/lib/analytics-client";

function analyticsConsentGiven() {\n  try { return JSON.parse(window.localStorage.getItem("kejetia-cookie-preferences") || "null")?.analytics === true; }\n  catch { return false; }\n}\n\ntype Props = Omit<ComponentProps<typeof Link>, "href" | "children" | "className" | "onClick"> & {
  href: string;
  campaignId: string;
  className?: string;
  children: ReactNode;
};

/** Link for paid campaign placements; impressions require at least 50% visibility. */
export default function AdvertisingTrackedLink({ href, campaignId, className, children, ...rest }: Props) {
  const element = useRef<HTMLAnchorElement | null>(null);
  const impressionSent = useRef(false);
  const clickSent = useRef(false);

  useEffect(() => {
    const node = element.current;
    if (!node || impressionSent.current || typeof IntersectionObserver === "undefined") return;
    let visible = false;
    const recordImpression = () => {
      if (!visible || impressionSent.current || !analyticsConsentGiven()) return;
      impressionSent.current = true;
      void trackAdvertisingEvent(campaignId, "impression");
      observer.disconnect();
    };
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5);
      recordImpression();
    }, { threshold: [0.5] });
    const onConsentChange = () => recordImpression();
    window.addEventListener("kejetia-cookie-preferences-updated", onConsentChange);
    observer.observe(node);
    return () => {
      observer.disconnect();
      window.removeEventListener("kejetia-cookie-preferences-updated", onConsentChange);
    };
  }, [campaignId]);

  return <Link
    {...rest}
    ref={element}
    href={href}
    className={className}
    onClick={() => {
      if (clickSent.current || !analyticsConsentGiven()) return;
      clickSent.current = true;
      void trackAdvertisingEvent(campaignId, "click");
    }}
  >{children}</Link>;
}
