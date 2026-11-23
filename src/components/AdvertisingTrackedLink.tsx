"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { trackAdvertisingEvent } from "@/lib/analytics-client";

type Props = Omit<ComponentProps<typeof Link>, "href" | "children" | "className" | "onClick"> & {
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
    if (!node || impressionSent.current) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
        impressionSent.current = true;
        void trackAdvertisingEvent(campaignId, "impression");
        observer.disconnect();
      }
    }, { threshold: [0.5] });
    observer.observe(node);
    return () => observer.disconnect();
  }, [campaignId]);

  return <Link
    {...rest}
    ref={element}
    href={href}
    className={className}
    onClick={() => {
      if (clickSent.current) return;
      clickSent.current = true;
      void trackAdvertisingEvent(campaignId, "click");
    }}
  >{children}</Link>;
}
