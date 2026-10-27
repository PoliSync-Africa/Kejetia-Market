"use client";

import { useEffect, useState, type ImgHTMLAttributes } from "react";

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
  const [currentSrc, setCurrentSrc] = useState(preferredSrc);

  useEffect(() => {
    setCurrentSrc(preferredSrc);
  }, [preferredSrc]);

  return (
    <img
      {...props}
      src={currentSrc}
      alt={alt || ""}
      onError={() => {
        if (currentSrc !== fallbackSrc) setCurrentSrc(fallbackSrc);
      }}
    />
  );
}
