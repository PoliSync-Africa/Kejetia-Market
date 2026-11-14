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
  const isRemoteImage = currentSrc.startsWith("http://") || currentSrc.startsWith("https://");
  const imageSrc = (() => {
    if (!isRemoteImage) return currentSrc;
    try {
      const imageUrl = new URL(currentSrc);
      if (imageUrl.hostname !== "images.unsplash.com") return currentSrc;

      // Keep remote image transformations at the source CDN instead of the
      // memory-constrained Next.js server image optimizer.
      const requestedWidth = typeof width === "number" ? width : 300;
      const cdnWidth = Math.min(1600, Math.max(320, Math.round(requestedWidth * 2)));
      imageUrl.searchParams.set("auto", "format");
      imageUrl.searchParams.set("fit", "max");
      imageUrl.searchParams.set("w", String(cdnWidth));
      imageUrl.searchParams.set("q", "65");
      return imageUrl.toString();
    } catch {
      return currentSrc;
    }
  })();

  return (
    <Image
      {...props}
      src={imageSrc}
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
