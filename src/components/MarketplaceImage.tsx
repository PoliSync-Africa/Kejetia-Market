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

  return (
    <Image
      {...props}
      src={currentSrc}
      alt={alt || ""}
      width={width ?? 300}
      height={height ?? 300}
      unoptimized={isRemoteImage}
      onError={() => {
        if (currentSrc !== fallbackSrc) setFailedSrc(preferredSrc);
      }}
    />
  );
}
