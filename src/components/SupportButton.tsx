"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";

const SUPPORT_NUMBER = "233540992581";
const POSITION_KEY = "kejetia-support-button-position";
const EDGE_GAP = 10;
const VIEWPORT_GAP = 12;

type Position = { x: number; y: number };
type SupportStyle = CSSProperties & Record<"--support-left" | "--support-top" | "--support-right" | "--support-bottom", string>;
type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  moved: boolean;
};

function clampPosition(position: Position, width: number, height: number, buttonWidth: number, buttonHeight: number): Position {
  const maxX = Math.max(VIEWPORT_GAP, width - buttonWidth - VIEWPORT_GAP);
  // Reserve the mobile bottom-navigation region even for restored or dragged positions.
  const bottomClearance = width <= 760 ? 120 : VIEWPORT_GAP;
  const maxY = Math.max(VIEWPORT_GAP, height - buttonHeight - bottomClearance);
  return {
    x: Math.max(VIEWPORT_GAP, Math.min(position.x, maxX)),
    y: Math.max(VIEWPORT_GAP, Math.min(position.y, maxY))
  };
}

export default function SupportButton() {
  const [position, setPosition] = useState<Position | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const buttonRef = useRef<HTMLAnchorElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(POSITION_KEY);
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (parsed && typeof parsed === "object" && "x" in parsed && "y" in parsed &&
          typeof parsed.x === "number" && Number.isFinite(parsed.x) &&
          typeof parsed.y === "number" && Number.isFinite(parsed.y)) {
        const element = buttonRef.current;
        const rect = element?.getBoundingClientRect();
        setPosition(clampPosition(
          { x: parsed.x, y: parsed.y },
          window.innerWidth,
          window.innerHeight,
          rect?.width ?? 72,
          rect?.height ?? 78
        ));
      }
    } catch {
      // Ignore unavailable storage or an invalid saved position.
    }
  }, []);

  useEffect(() => {
    if (!position) return;
    const keepOnScreen = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      setPosition((current) => current ? clampPosition(
        current, window.innerWidth, window.innerHeight, rect?.width ?? 72, rect?.height ?? 78
      ) : current);
    };
    window.addEventListener("resize", keepOnScreen);
    return () => window.removeEventListener("resize", keepOnScreen);
  }, [position]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      moved: false
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.startX) > 5 || Math.abs(event.clientY - drag.startY) > 5) {
      drag.moved = true;
      setIsDragging(true);
    }
    if (!drag.moved) return;
    const element = buttonRef.current;
    const rect = element?.getBoundingClientRect();
    setPosition(clampPosition(
      { x: event.clientX - drag.offsetX, y: event.clientY - drag.offsetY },
      window.innerWidth,
      window.innerHeight,
      rect?.width ?? 72,
      rect?.height ?? 78
    ));
  };

  const finishDrag = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressClickRef.current = true;
      const rect = buttonRef.current?.getBoundingClientRect();
      const width = rect?.width ?? 72;
      const height = rect?.height ?? 78;
      const current = position ?? { x: rect?.left ?? window.innerWidth - width - EDGE_GAP, y: rect?.top ?? window.innerHeight - height - 90 };
      const clamped = clampPosition(current, window.innerWidth, window.innerHeight, width, height);
      const snapped = {
        x: clamped.x + width / 2 < window.innerWidth / 2 ? EDGE_GAP : window.innerWidth - width - EDGE_GAP,
        y: clamped.y
      };
      setPosition(snapped);
      try {
        window.localStorage.setItem(POSITION_KEY, JSON.stringify(snapped));
      } catch {
        // The control remains draggable for this session if storage is unavailable.
      }
    }
    dragRef.current = null;
    setIsDragging(false);
  };

  const positionStyle: SupportStyle | undefined = position ? {
    "--support-left": `${position.x}px`,
    "--support-top": `${position.y}px`,
    "--support-right": "auto",
    "--support-bottom": "auto"
  } : undefined;

  return (
    <a
      ref={buttonRef}
      className={`support-float${isDragging ? " is-dragging" : ""}`}
      style={positionStyle}
      href={`https://wa.me/${SUPPORT_NUMBER}?text=${encodeURIComponent("Hello Kejetia Market Support, I need assistance.")}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact Kejetia Market support on WhatsApp. Drag to reposition."
      title="Drag to reposition · Contact support on WhatsApp"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClick={(event) => {
        if (suppressClickRef.current) {
          event.preventDefault();
          suppressClickRef.current = false;
          return;
        }
        if (isDragging) event.preventDefault();
      }}
    >
      <span className="support-float-icon" aria-hidden="true">
        <svg className="whatsapp-logo" viewBox="0 0 32 32" width="25" height="25" fill="currentColor" aria-hidden="true"><path d="M16.03 3.2A12.55 12.55 0 0 0 5.22 22.13L3.5 28.4l6.43-1.68a12.6 12.6 0 1 0 6.1-23.52Zm0 22.86c-1.82 0-3.6-.49-5.15-1.42l-.37-.22-3.82 1 .99-3.72-.24-.38A10.28 10.28 0 1 1 16.03 26.06Zm5.64-7.7c-.31-.16-1.85-.91-2.14-1.02-.29-.1-.5-.16-.71.16-.21.31-.81 1.02-.99 1.23-.18.21-.36.24-.67.08-.31-.16-1.31-.48-2.5-1.53-.93-.83-1.56-1.85-1.74-2.16-.18-.31-.02-.48.14-.64.14-.14.31-.36.47-.54.16-.18.21-.31.31-.52.1-.21.05-.39-.03-.55-.08-.16-.71-1.7-.97-2.33-.26-.61-.52-.53-.71-.54l-.6-.01c-.21 0-.55.08-.84.39-.29.31-1.1 1.07-1.1 2.61s1.13 3.03 1.29 3.24c.16.21 2.22 3.39 5.38 4.75.75.32 1.34.51 1.8.65.76.24 1.45.21 1.99.13.61-.09 1.85-.76 2.11-1.49.26-.73.26-1.36.18-1.49-.08-.13-.29-.21-.6-.37Z"/></svg>
      </span>
      <span className="support-float-label">Contact Us</span>
    </a>
  );
}
