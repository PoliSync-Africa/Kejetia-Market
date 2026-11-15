"use client";

import { useEffect, useRef, useState } from "react";

const SUPPORT_NUMBER = "233540992581";
const POSITION_KEY = "kejetia-support-button-position";
const BUTTON_WIDTH = 78;
const BUTTON_HEIGHT = 86;
const EDGE_GAP = 10;

type SavedPosition = { side: "left" | "right"; top: number };
type DragState = { pointerId: number; startX: number; startY: number; left: number; top: number; moved: boolean };

export default function SupportButton() {
  const [position, setPosition] = useState<SavedPosition | null>(null);
  const drag = useRef<DragState | null>(null);
  const suppressClick = useRef(false);
  const anchorRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(POSITION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as SavedPosition;
        if ((parsed.side === "left" || parsed.side === "right") && Number.isFinite(parsed.top)) {
          setPosition({
            side: parsed.side,
            top: Math.max(EDGE_GAP, Math.min(parsed.top, window.innerHeight - BUTTON_HEIGHT - EDGE_GAP)),
          });
        }
      }
    } catch {
      // Storage can be disabled; the support button still works at its default position.
    }
  }, []);

  useEffect(() => {
    const keepOnScreen = () => {
      setPosition((current) => {
        if (!current) return current;
        const next = { ...current, top: Math.max(EDGE_GAP, Math.min(current.top, window.innerHeight - BUTTON_HEIGHT - EDGE_GAP)) };
        try {
          window.localStorage.setItem(POSITION_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage restrictions and keep the in-memory position.
        }
        return next;
      });
    };
    window.addEventListener("resize", keepOnScreen);
    return () => window.removeEventListener("resize", keepOnScreen);
  }, []);

  const startDrag = (event: React.PointerEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      moved: false,
    };
    suppressClick.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const moveDrag = (event: React.PointerEvent<HTMLAnchorElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - current.startX;
    const deltaY = event.clientY - current.startY;
    if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) current.moved = true;
    if (!current.moved) return;

    const maxLeft = Math.max(EDGE_GAP, window.innerWidth - BUTTON_WIDTH - EDGE_GAP);
    const maxTop = Math.max(EDGE_GAP, window.innerHeight - BUTTON_HEIGHT - EDGE_GAP);
    const left = Math.max(EDGE_GAP, Math.min(current.left + deltaX, maxLeft));
    const top = Math.max(EDGE_GAP, Math.min(current.top + deltaY, maxTop));
    setPosition({ side: left + BUTTON_WIDTH / 2 < window.innerWidth / 2 ? "left" : "right", top });
    event.preventDefault();
  };

  const endDrag = (event: React.PointerEvent<HTMLAnchorElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!current.moved) return;
    suppressClick.current = true;
    const rect = event.currentTarget.getBoundingClientRect();
    const next: SavedPosition = {
      side: rect.left + rect.width / 2 < window.innerWidth / 2 ? "left" : "right",
      top: Math.max(EDGE_GAP, Math.min(rect.top, window.innerHeight - rect.height - EDGE_GAP)),
    };
    setPosition(next);
    try {
      window.localStorage.setItem(POSITION_KEY, JSON.stringify(next));
    } catch {
      // The control remains draggable for this page view if storage is unavailable.
    }
  };

  const style = position
    ? ({
        "--support-top": `${position.top}px`,
        "--support-left": position.side === "left" ? `${EDGE_GAP}px` : "auto",
        "--support-right": position.side === "right" ? `${EDGE_GAP}px` : "auto",
        "--support-bottom": "auto",
      } as React.CSSProperties)
    : undefined;

  return (
    <a
      ref={anchorRef}
      className={`support-float${drag.current?.moved ? " is-dragging" : ""}`}
      style={style}
      href={`https://wa.me/${SUPPORT_NUMBER}?text=${encodeURIComponent("Hello Kejetia Market Support, I need assistance.")}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact Kejetia Market support on WhatsApp. Drag to reposition."
      title="Drag to move this WhatsApp support button"
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={(event) => {
        if (suppressClick.current) {
          event.preventDefault();
          suppressClick.current = false;
        }
      }}
    >
      <span className="support-float-icon" aria-hidden="true">
        <svg className="whatsapp-logo" viewBox="0 0 32 32" width="25" height="25" fill="currentColor" aria-hidden="true"><path d="M16.03 3.2A12.55 12.55 0 0 0 5.22 22.13L3.5 28.4l6.43-1.68a12.6 12.6 0 1 0 6.1-23.52Zm0 22.86c-1.82 0-3.6-.49-5.15-1.42l-.37-.22-3.82 1 .99-3.72-.24-.38A10.28 10.28 0 1 1 16.03 26.06Zm5.64-7.7c-.31-.16-1.85-.91-2.14-1.02-.29-.1-.5-.16-.71.16-.21.31-.81 1.02-.99 1.23-.18.21-.36.24-.67.08-.31-.16-1.31-.48-2.5-1.53-.93-.83-1.56-1.85-1.74-2.16-.18-.31-.02-.48.14-.64.14-.14.31-.36.47-.54.16-.18.21-.31.31-.52.1-.21.05-.39-.03-.55-.08-.16-.71-1.7-.97-2.33-.26-.61-.52-.53-.71-.54l-.6-.01c-.21 0-.55.08-.84.39-.29.31-1.1 1.07-1.1 2.61s1.13 3.03 1.29 3.24c.16.21 2.22 3.39 5.38 4.75.75.32 1.34.51 1.8.65.76.24 1.45.21 1.99.13.61-.09 1.85-.76 2.11-1.49.26-.73.26-1.36.18-1.49-.08-.13-.29-.21-.6-.37Z"/></svg>
      </span>
      <span className="support-float-label">Contact Us</span>
    </a>
  );
}
