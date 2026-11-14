"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

type MarketplaceImageProps = Omit<ImageProps, "src" | "onError"> & {
  src?: string | null;
  fallbackSrc?: string;
};

/**
 * Image wrapper for catalogue and cart thumbnails.
 * Optimizes same-origin assets and images from the configured public R2 bucket.
 * Recovers from stale, private, or unavailable image URLs without leaving a blank box.
 */
function isOptimizableSource(source: string): boolean {
  if (source.startsWith("/")) return true;
  const publicStorageUrl = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  if (!publicStorageUrl) return false;
  try {
    const imageUrl = new URL(source);
    const storageUrl = new URL(publicStorageUrl);
    const basePath = storageUrl.pathname.endsWith("/") ? storageUrl.pathname.slice(0, -1) : storageUrl.pathname;
    return storageUrl.protocol === "https:" && imageUrl.protocol === "https:" &&
      imageUrl.origin === storageUrl.origin && imageUrl.pathname.startsWith(`${basePath}/`) &&
      !imageUrl.search && !imageUrl.hash && !imageUrl.username && !imageUrl.password;
  } catch {
    return false;
  }
}

export default function MarketplaceImage({
  src,
  fallbackSrc = "/assets/product-image-placeholder.svg",
  alt,
  width,
  height,
  ...props
}: MarketplaceImageProps) {
  const preferredSrc = typeof src === "string" && src.trim() ? src.trim() : fallbackSrc;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const currentSrc = failedSrc === preferredSrc ? fallbackSrc : preferredSrc;

  return (
    <Image
      {...props}
      src={currentSrc}
      alt={alt || ""}
      width={width ?? 300}
      height={height ?? 300}
      unoptimized={!isOptimizableSource(currentSrc)}
      onError={() => {
        if (currentSrc !== fallbackSrc) setFailedSrc(preferredSrc);
      }}
    />
  );
}
