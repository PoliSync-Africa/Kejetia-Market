"use client";

import { useEffect } from "react";

export default function GlobalErrorBoundary({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep a digest for support/debugging without exposing technical details to shoppers.
    if (error.digest) console.error("Kejetia storefront rendering error:", error.digest);
  }, [error]);

  return (
    <main
      role="alert"
      style={{
        minHeight: "65vh",
        display: "grid",
        placeItems: "center",
        padding: "32px 20px",
        background: "#fffaf4",
        color: "#25211e",
        textAlign: "center"
      }}
    >
      <section style={{ width: "100%", maxWidth: 480 }}>
        <p style={{ color: "var(--brand-orange-contrast)", fontWeight: 800, letterSpacing: ".08em", fontSize: 12 }}>
          KEJETIA ONLINE MALL
        </p>
        <h1 style={{ fontSize: "clamp(24px, 5vw, 34px)", lineHeight: 1.2, margin: "12px 0" }}>
          We’re having trouble loading this page
        </h1>
        <p style={{ color: "#5b554f", lineHeight: 1.6, margin: "0 auto 24px" }}>
          Your account and orders have not been changed. Please try loading the page again.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
          <button
            type="button"
            onClick={reset}
            style={{
              border: 0,
              borderRadius: 10,
              padding: "12px 18px",
              background: "var(--brand-orange-contrast)",
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer"
            }}
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              border: "1px solid #ded5ca",
              borderRadius: 10,
              padding: "12px 18px",
              background: "#fff",
              color: "#25211e",
              fontWeight: 700,
              cursor: "pointer"
            }}
          >
            Reload page
          </button>
        </div>
      </section>
    </main>
  );
}
