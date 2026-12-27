"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

type PanelColumns = { desktop: number; tablet: number; mobile: number };

type MarketplaceAnnouncementPanelsProps = {
  id: string;
  label: string;
  className: string;
  viewportClassName: string;
  trackClassName: string;
  items: readonly ReactNode[];
  interval?: number;
  columns?: PanelColumns;
};

type PanelProps = {
  id: string;
  label: string;
  items: readonly ReactNode[];
  interval: number;
};

/* One self-contained announcement panel. Hover, focus, touch, playback and
   the visible slide are all local state, so panels never affect each other. */
function AnnouncementPanel({ id, label, items, interval }: PanelProps) {
  const [slide, setSlide] = useState<{ active: number; previous: number | null; direction: "next" | "previous" }>({ active: 0, previous: null, direction: "next" });
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [touching, setTouching] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const mouseDragRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const suppressClickRef = useRef(false);
  const itemCount = items.length;
  const active = Math.min(slide.active, Math.max(0, itemCount - 1));
  const lowerLabel = label.toLowerCase();

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPlaying(!media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const move = (step: 1 | -1) => {
    if (itemCount < 2) return;
    setSlide((current) => {
      const from = Math.min(current.active, itemCount - 1);
      return { active: (from + step + itemCount) % itemCount, previous: from, direction: step === 1 ? "next" : "previous" };
    });
  };

  const running = playing && !hovered && !focusWithin && !touching && itemCount > 1;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setSlide((current) => {
        const from = Math.min(current.active, itemCount - 1);
        return { active: (from + 1) % itemCount, previous: from, direction: "next" };
      });
    }, interval);
    return () => window.clearInterval(timer);
  }, [interval, itemCount, running]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
    else if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("a, button, input, select, textarea")) return;
    mouseDragRef.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = mouseDragRef.current;
    mouseDragRef.current = null;
    if (!start || start.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 36 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    suppressClickRef.current = true;
    window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    move(deltaX < 0 ? 1 : -1);
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    setTouching(true);
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    const touch = event.changedTouches[0];
    touchStartRef.current = null;
    setTouching(false);
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 36 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    move(deltaX < 0 ? 1 : -1);
  };

  return (
    <div
      className="market-announcement-panel"
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      data-announcement-panel={id}
      data-active-index={active}
      data-running={running ? "true" : "false"}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false);
      }}
      onKeyDown={handleKeyDown}
    >
      {itemCount > 1 && <button type="button" className="market-announcement-control market-announcement-step market-announcement-previous" aria-label={`Previous: ${lowerLabel}`} onClick={() => move(-1)}>
        <ChevronLeft size={14} strokeWidth={2.2} aria-hidden="true" />
      </button>}
      <div
        className="market-announcement-stage"
        data-direction={slide.direction}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { mouseDragRef.current = null; }}
        onClickCapture={(event) => { if (suppressClickRef.current) { event.preventDefault(); event.stopPropagation(); suppressClickRef.current = false; } }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { touchStartRef.current = null; setTouching(false); }}
      >
        {items.map((item, index) => (
          <div
            key={`${id}-${index}`}
            className={`market-announcement-frame${index === active ? " is-active" : index === slide.previous ? " is-leaving" : ""}`}
            aria-hidden={index !== active}
          >
            {item}
          </div>
        ))}
      </div>
      {itemCount > 1 && <>
        <button type="button" className="market-announcement-control market-announcement-step market-announcement-next" aria-label={`Next: ${lowerLabel}`} onClick={() => move(1)}>
          <ChevronRight size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <button type="button" className="market-announcement-control market-announcement-playback" aria-label={`${playing ? "Pause" : "Play"}: ${lowerLabel}`} onClick={() => setPlaying((current) => !current)}>
          {playing ? <Pause size={12} strokeWidth={2.4} aria-hidden="true" /> : <Play size={12} strokeWidth={2.4} aria-hidden="true" />}
        </button>
      </>}
    </div>
  );
}

/* Splits the existing announcements across side-by-side panels: three on
   desktop, two on tablet and one on phones, so every item stays reachable. */
export default function MarketplaceAnnouncementPanels({
  id,
  label,
  className,
  viewportClassName,
  trackClassName,
  items,
  interval = 6000,
  columns = { desktop: 1, tablet: 1, mobile: 1 },
}: MarketplaceAnnouncementPanelsProps) {
  const [panelCount, setPanelCount] = useState(columns.desktop);
  const { desktop, tablet, mobile } = columns;

  useEffect(() => {
    const update = () => setPanelCount(window.innerWidth <= 760 ? mobile : window.innerWidth < 1100 ? tablet : desktop);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [desktop, mobile, tablet]);

  const count = Math.max(1, Math.min(panelCount, items.length));
  const panels = Array.from({ length: count }, (_, panel) => items.filter((_, index) => index % count === panel));

  return (
    <div className={`market-announcement-lane ${className}`} aria-label={label}>
      <div className={viewportClassName}>
        <div className={trackClassName} data-panel-count={count}>
          {panels.map((panelItems, panel) => (
            <AnnouncementPanel
              key={`${id}-${count}-${panel}`}
              id={`${id}-${panel + 1}`}
              label={count > 1 ? `${label}, panel ${panel + 1} of ${count}` : label}
              items={panelItems}
              interval={interval + panel * 1100}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
