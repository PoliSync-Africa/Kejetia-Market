"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness } from "lucide-react";
import type { LucideIcon } from "lucide-react";
type RailCategory = { name: string; label: string; Icon: LucideIcon };
// Swipeable category row. It drifts forward on its own, stops while touched,
// and never moves for visitors who prefer reduced motion.
export default function MobileCategoryRail({ categories, active, onSelect, serviceLabel = "Jobs & Careers" }: { categories: RailCategory[]; active: string; onSelect: (name: string) => void; serviceLabel?: string }) {
  const router = useRouter();
  const rail = useRef<HTMLUListElement>(null);
  const held = useRef(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      const el = rail.current;
      if (!el || held.current || document.visibilityState !== "visible") return;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + 88, behavior: "smooth" });
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);
  const hold = () => { held.current = true; };
  const release = () => { window.setTimeout(() => { held.current = false; }, 4000); };
  return <nav className="kj-mobile-category-rail" aria-label="Shop by category">
    <ul ref={rail} onTouchStart={hold} onTouchEnd={release} onTouchCancel={release} onPointerEnter={hold} onPointerLeave={release} onFocusCapture={hold} onBlurCapture={release}>
      {categories.map(({ name, label, Icon }) => <li key={name}><button type="button" aria-pressed={active === name} onClick={() => onSelect(name)}><span aria-hidden="true"><Icon size={22} strokeWidth={1.8} /></span><b>{label}</b></button></li>)}<li key="jobs-careers"><button type="button" aria-label="Open Jobs and Careers" onClick={() => router.push("/jobs")}><span aria-hidden="true"><BriefcaseBusiness size={22} strokeWidth={1.8} /></span><b>{serviceLabel}</b></button></li>
    </ul>
  </nav>;
}
