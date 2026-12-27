// Transform only the existing public image CDN, never arbitrary hosts.
export function getResponsiveHeroImageUrl(src, width) {
  if (!src.startsWith("https://images.unsplash.com/")) return src;
  const candidate = new URL(src);
  const originalWidth = Number(candidate.searchParams.get("w")) || 1200;
  const originalHeight = Number(candidate.searchParams.get("h")) || 760;
  const responsiveWidth = Math.max(1, Math.round(Number(width) || originalWidth));
  candidate.searchParams.set("w", String(responsiveWidth));
  candidate.searchParams.set("h", String(Math.round(responsiveWidth * originalHeight / originalWidth)));
  candidate.searchParams.set("q", "75");
  candidate.searchParams.set("auto", "format");
  candidate.searchParams.set("fit", "crop");
  return candidate.toString();
}

export function getResponsiveHeroImageSrcSet(src) {
  if (!src.startsWith("https://images.unsplash.com/")) return undefined;
  const original = new URL(src);
  const originalWidth = Number(original.searchParams.get("w")) || 1200;
  const originalHeight = Number(original.searchParams.get("h")) || 760;
  return [320, 480, 768, 1200, 1600].map((width) => {
    const candidate = new URL(original);
    candidate.searchParams.set("w", String(width));
    candidate.searchParams.set("h", String(Math.round(width * originalHeight / originalWidth)));
    candidate.searchParams.set("q", "75");
    candidate.searchParams.set("auto", "format");
    candidate.searchParams.set("fit", "crop");
    return `${candidate.toString()} ${width}w`;
  }).join(", ");
}
