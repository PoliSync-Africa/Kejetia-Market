"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

export interface LiquidMetalButtonProps {
  label?: string;
  onClick?: () => void;
  viewMode?: "text" | "icon";
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
}

/**
 * A compact, brand-aligned metallic button for Kejetia Online Mall.
 * Uses the project's existing React and Lucide dependencies; no Tailwind,
 * shadcn setup, shader package, or additional runtime dependency is required.
 */
export function LiquidMetalButton({
  label = "Get started",
  onClick,
  viewMode = "text",
  disabled = false,
  type = "button",
}: LiquidMetalButtonProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const iconOnly = viewMode === "icon";
  const accessibleLabel = iconOnly ? label : undefined;

  useEffect(() => {
    const styleId = "kejetia-liquid-metal-button-styles";
    if (document.getElementById(styleId)) return;

    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      @keyframes kejetia-button-sheen {
        0% { transform: translateX(-160%) skewX(-18deg); }
        100% { transform: translateX(260%) skewX(-18deg); }
      }
      @media (prefers-reduced-motion: reduce) {
        .kejetia-liquid-metal-sheen { animation: none !important; }
      }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const size = iconOnly ? 40 : undefined;

  return (
    <button
      type={type}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setIsPressed(false);
      }}
      onMouseDown={() => setIsPressed(true)}
      onMouseUp={() => setIsPressed(false)}
      onBlur={() => setIsPressed(false)}
      disabled={disabled}
      aria-label={accessibleLabel}
      title={iconOnly ? label : undefined}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        minWidth: size ?? 132,
        width: size,
        height: size ?? 40,
        overflow: "hidden",
        padding: iconOnly ? 0 : "0 16px",
        border: "1px solid #d94d00",
        borderRadius: 999,
        backgroundColor: disabled ? "#f3f4f6" : "#ff5a00",
        color: disabled ? "#7b8490" : "#ffffff",
        boxShadow: isPressed
          ? "inset 0 1px 3px rgba(0,0,0,.16)"
          : isHovered
            ? "0 3px 10px rgba(255,90,0,.2)"
            : "0 1px 2px rgba(23,27,36,.08)",
        fontFamily: "inherit",
        fontSize: 13,
        fontWeight: 600,
        lineHeight: 1,
        letterSpacing: "0.01em",
        cursor: disabled ? "not-allowed" : "pointer",
        transform: isPressed ? "translateY(1px)" : "translateY(0)",
        transition: "box-shadow 160ms ease, transform 120ms ease, background-color 160ms ease",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        aria-hidden="true"
        className="kejetia-liquid-metal-sheen"
        style={{
          position: "absolute",
          inset: "-30% auto -30% -30%",
          width: "22%",
          backgroundColor: "rgba(255,255,255,.32)",
          transform: "translateX(-160%) skewX(-18deg)",
          animation: isHovered && !disabled ? "kejetia-button-sheen 900ms ease-out 1" : "none",
          pointerEvents: "none",
        }}
      />
      {iconOnly ? <Sparkles size={16} strokeWidth={1.8} aria-hidden="true" /> : <span>{label}</span>}
    </button>
  );
}

export default LiquidMetalButton;
