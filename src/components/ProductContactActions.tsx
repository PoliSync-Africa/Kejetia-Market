"use client";

import { useEffect, useState } from "react";

type VendorContact = {
  phone?: unknown;
  whatsappPhone?: unknown;
};

type ProductContactActionsProps = {
  productId: string;
  productName: string;
  priceLabel: string | null;
  productUrl: string;
};

function normalizeWhatsAppNumber(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) {
    digits = `233${digits.slice(1)}`;
  } else if (digits.length === 9) {
    digits = `233${digits}`;
  }
  return /^233\d{9}$/.test(digits) ? digits : "";
}

function normalizeTelephoneNumber(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  const safe = trimmed.replace(/[^\d+]/g, "");
  return /^\+?\d{7,15}$/.test(safe) ? safe : "";
}

export default function ProductContactActions({
  productId,
  productName,
  priceLabel,
  productUrl,
}: ProductContactActionsProps) {
  const [contact, setContact] = useState<VendorContact | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadContact() {
      try {
        const response = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!cancelled && response.ok && data?.vendorContact && typeof data.vendorContact === "object") {
          setContact(data.vendorContact as VendorContact);
        }
      } catch {
        // Keep the contact actions unavailable if the approved public endpoint cannot be reached.
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }

    void loadContact();
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const whatsappNumber = normalizeWhatsAppNumber(contact?.whatsappPhone);
  const telephoneNumber = normalizeTelephoneNumber(contact?.phone);
  const message = [
    `Hello, I'm interested in ${productName} listed on Kejetia Online Mall.`,
    priceLabel ? `Price: ${priceLabel}` : "",
    `Product link: ${productUrl}`,
    "Is this product available?",
  ].filter(Boolean).join("\n");
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
    : "";

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24, alignItems: "center" }}>
      {whatsappHref ? (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Ask the seller about ${productName} on WhatsApp`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            background: "#25D366",
            color: "#082b16",
            padding: "13px 18px",
            borderRadius: 9,
            fontWeight: 800,
            textDecoration: "none",
            minHeight: 46,
          }}
        >
          <span aria-hidden="true">◉</span>
          Chat with seller on WhatsApp
        </a>
      ) : (
        <span role="status" style={{ color: "#555", fontSize: 14 }}>
          {loaded ? "WhatsApp contact is not available for this listing." : "Loading seller contact…"}
        </span>
      )}
      {telephoneNumber && (
        <a
          href={`tel:${telephoneNumber}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#FF5A00",
            color: "#fff",
            padding: "13px 18px",
            borderRadius: 9,
            fontWeight: 800,
            textDecoration: "none",
            minHeight: 46,
          }}
        >
          Call seller
        </a>
      )}
    </div>
  );
}
