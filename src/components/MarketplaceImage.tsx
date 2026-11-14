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
 * Keep remote images unoptimized because seller/R2 hosts are not configured as
 * trusted Next.js image hosts. Let Next.js optimize same-origin assets instead.
 */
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
  const isRemoteImage = /^https?:\/\//i.test(currentSrc);
  const canOptimizeRemoteImage = (() => {
    if (!isRemoteImage) return false;
    try {
      const imageUrl = new URL(currentSrc);
      const publicR2Url = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
      const r2Origin = publicR2Url ? new URL(publicR2Url).origin : null;
      return imageUrl.protocol === "https:" &&
        (imageUrl.hostname === "images.unsplash.com" || imageUrl.origin === r2Origin);
    } catch {
      return false;
    }
  })();

  return (
    <Image
      {...props}
      src={currentSrc}
      alt={alt || ""}
      width={width ?? 300}
      height={height ?? 300}
      // Optimize only allowlisted public origins; leave other remote URLs alone.\n      unoptimized={isRemoteImage && !canOptimizeRemoteImage}
      onError={() => {
        if (currentSrc !== fallbackSrc) setFailedSrc(preferredSrc);
      }}
    />
  );
}
