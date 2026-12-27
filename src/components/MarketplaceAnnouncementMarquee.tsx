"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";

type Props = {
  label: string;
  items: readonly ReactNode[];
  /** Seconds each announcement takes to cross; higher is slower. */
  secondsPerItem?: number;
};

/**
 * The top orange announcement bar: one line of announcements drifting slowly to
 * the left in a loop. It pauses while hovered, focused or touched, has a
 * pause button on larger screens, and stays still (and scrollable by hand) for
 * visitors who ask for reduced motion.
 */
export default function MarketplaceAnnouncementMarquee({ label, items, secondsPerItem = 11 }: Props) {
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);

  // Decided after mount: the server cannot read the visitor's motion setting.
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPlaying(!media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  if (items.length === 0) return null;
  const running = playing && !held;
  const trackStyle: CSSProperties = {
    animationDuration: `${Math.max(36, items.length * secondsPerItem)}s`,
    animationPlayState: running ? "running" : "paused"
  };

  return (
    <div className="market-announcement-lane market-announcement-lane-primary kj-announcement-marquee" role="group" aria-label={label} data-running={running ? "true" : "false"}>
      <div
        className="kj-marquee-viewport"
        data-still={playing ? "false" : "true"}
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        onFocusCapture={() => setHeld(true)}
        onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false); }}
        onTouchStart={() => setHeld(true)}
        onTouchEnd={() => setHeld(false)}
        onTouchCancel={() => setHeld(false)}
      >
        <div className="kj-marquee-track" style={trackStyle}>
          <div className="kj-marquee-group">
            {items.map((item, index) => <div className="kj-marquee-item" key={`a-${index}`}>{item}</div>)}
          </div>
          {/* A second copy makes the loop seamless; it is hidden from keyboards and screen readers. */}
          <div className="kj-marquee-group" aria-hidden="true" inert>
            {items.map((item, index) => <div className="kj-marquee-item" key={`b-${index}`}>{item}</div>)}
          </div>
        </div>
      </div>
      <button type="button" className="market-announcement-control market-announcement-playback kj-marquee-playback" aria-label={`${playing ? "Pause" : "Play"}: ${label.toLowerCase()}`} onClick={() => setPlaying((current) => !current)}>
        {playing ? <Pause size={12} strokeWidth={2.4} aria-hidden="true" /> : <Play size={12} strokeWidth={2.4} aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Announcement text with an optional text animation (no images). */
export function AnimatedAnnouncementText({ text, animation }: { text: string; animation?: string }) {
  if (animation === "wave") {
    return <span className="kj-text-anim kj-text-anim-wave" role="text" aria-label={text}>
      {Array.from(text).map((character, index) => <span key={index} aria-hidden="true" style={{ "--kj-i": index } as CSSProperties}>{character === " " ? "\u00a0" : character}</span>)}
    </span>;
  }
  return <span className={animation === "pulse" || animation === "highlight" ? `kj-text-anim kj-text-anim-${animation}` : "kj-text-anim"}>{text}</span>;
}
