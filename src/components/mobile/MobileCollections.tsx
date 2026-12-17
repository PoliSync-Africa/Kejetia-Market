"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { nextMobileSlide } from "@/lib/mobile-navigation.mjs";
type Slide = { eyebrow: string; title: string; copy: string; cta: string; image: string };
export default function MobileCollections({ slides, onBrowse }: { slides: readonly [Slide, Slide, Slide]; onBrowse: () => void }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const start = useRef<number | null>(null);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPlaying(!motion.matches);
    const changed = () => { if (motion.matches) setPlaying(false); };
    motion.addEventListener("change", changed);
    return () => motion.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") setIndex(i => nextMobileSlide(i, 1)); }, 6000);
    return () => window.clearInterval(timer);
  }, [playing]);
  const move = (direction: number) => { setPlaying(false); setIndex(i => nextMobileSlide(i, direction)); };
  const slide = slides[index];
  return <section className="kj-mobile-collections" aria-label="Mobile featured collections" aria-roledescription="carousel" onKeyDown={event => {
    if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
    if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
  }}>
    <div className="kj-mobile-collection-track" onPointerDown={event => { start.current = event.clientX; }} onPointerCancel={() => { start.current = null; }} onPointerUp={event => {
      if (start.current !== null && Math.abs(event.clientX - start.current) >= 40) move(event.clientX < start.current ? 1 : -1);
      start.current = null;
    }}>
      {/* Existing repository image; dimensions reserve space before it loads. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={slide.image} width={1200} height={760} alt="" fetchPriority="high" />
      <div className="kj-mobile-collection-copy" role="group" aria-roledescription="slide" aria-label={`${index + 1} of 3`}><small>{slide.eyebrow}</small><h2>{slide.title}</h2><p>{slide.copy}</p><button type="button" onClick={onBrowse}>{slide.cta}</button></div>
    </div>
    <div className="kj-mobile-collection-controls"><button type="button" aria-label="Previous mobile collection" onClick={() => move(-1)}><ChevronLeft size={18}/></button><div role="group" aria-label="Choose mobile collection">{[0,1,2].map(i => <button key={i} type="button" aria-label={`Show mobile collection ${i+1} of 3`} aria-pressed={i === index} onClick={() => { setPlaying(false); setIndex(i); }}><span /></button>)}</div><button type="button" aria-label={playing ? "Pause mobile collections" : "Play mobile collections"} onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={16}/> : <Play size={16}/>}</button><button type="button" aria-label="Next mobile collection" onClick={() => move(1)}><ChevronRight size={18}/></button></div>
  </section>;
}
