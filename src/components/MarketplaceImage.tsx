"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

type MarketplaceImageProps = Omit<ImageProps, "src" | "onError"> & {
  src?: string | null;
  fallbackSrc?: string;
};

/**
 * Image wrapper for catalogue and cart thumbnails.
 * Recovers from stale, private, or unavailable image URLs without leaving a blank box.
 *
 * Remote product media is delivered directly from its public host instead of
 * passing through the Next.js image optimizer on the memory-constrained app
 * instance. Keep responsive sizing hints for browser-native source selection.
 */
export default function MarketplaceImage({
  src,
  fallbackSrc = "/assets/product-image-placeholder.svg",
  alt,
  width,
  height,
  sizes = "(max-width: 640px) 45vw, 300px",
  ...props
}: MarketplaceImageProps) {
  const preferredSrc = typeof src === "string" && src.trim() ? src.trim() : fallbackSrc;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const currentSrc = failedSrc === preferredSrc ? fallbackSrc : preferredSrc;
  const isRemoteImage = /^https?:\/\//i.test(currentSrc);

  return (
    <Image
      {...props}
      src={currentSrc}
      alt={alt || ""}
      width={width ?? 300}
      height={height ?? 300}
      sizes={sizes}
      unoptimized={isRemoteImage}
      onError={() => {
        if (currentSrc !== fallbackSrc) setFailedSrc(preferredSrc);
      }}
    />
  );
}
