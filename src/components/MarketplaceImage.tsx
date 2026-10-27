"use client";

import { useState, type ImgHTMLAttributes } from "react";

type MarketplaceImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> & {
  src?: string | null;
  fallbackSrc?: string;
};

/**
 * Image wrapper for catalogue and cart thumbnails.
 * Recovers from stale, private, or unavailable image URLs without leaving a blank box.
 */
export default function MarketplaceImage({
  src,
  fallbackSrc = "/assets/product-image-placeholder.svg",
  alt,
  ...props
}: MarketplaceImageProps) {
  const preferredSrc = typeof src === "string" && src.trim() ? src.trim() : fallbackSrc;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const currentSrc = failedSrc === preferredSrc ? fallbackSrc : preferredSrc;

  return (
    <img
      {...props}
      src={currentSrc}
      alt={alt || ""}
      onError={() => {
        if (currentSrc !== fallbackSrc) setFailedSrc(preferredSrc);
      }}
    />
  );
}
