import type { ImgHTMLAttributes } from "react";

type ResponsiveUnsplashImageProps = {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
};

const WIDTHS = [320, 640, 960, 1200] as const;

function transformUnsplashSource(src: string, width: number): string {
  const url = new URL(src);
  url.searchParams.set("auto", "format");
  url.searchParams.set("fit", "crop");
  url.searchParams.set("w", String(width));
  url.searchParams.set("q", "75");
  return url.toString();
}

/**
 * Delivers static homepage Unsplash artwork directly from its CDN using
 * responsive candidates, so mobile browsers don't download a 1200px asset
 * for a roughly half-viewport card and the app image optimizer stays bypassed.
 */
export default function ResponsiveUnsplashImage({
  src,
  alt,
  className,
  sizes = "(max-width: 760px) 50vw, 50vw",
  priority = false,
}: ResponsiveUnsplashImageProps) {
  let isAllowedUnsplashSource = false;
  try {
    const url = new URL(src);
    isAllowedUnsplashSource = url.protocol === "https:" && url.hostname === "images.unsplash.com";
  } catch {
    // Keep invalid or non-Unsplash URLs out of generated srcset candidates.
  }

  const responsiveSources = isAllowedUnsplashSource
    ? WIDTHS.map((width) => `${transformUnsplashSource(src, width)} ${width}w`).join(", ")
    : undefined;
  const imageSrc = isAllowedUnsplashSource ? transformUnsplashSource(src, 640) : src;

  const imageProps: ImgHTMLAttributes<HTMLImageElement> = {
    src: imageSrc,
    srcSet: responsiveSources,
    sizes: responsiveSources ? sizes : undefined,
    alt,
    className,
    loading: priority ? "eager" : "lazy",
    fetchPriority: priority ? "high" : "auto",
    decoding: "async",
  };

  // Intentional native img: srcset selection happens at Unsplash's CDN and
  // avoids both a fixed-size download and work on the app's image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...imageProps} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />;
}
