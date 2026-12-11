import { existsSync } from "node:fs";
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../public/kejetia-logo-square-512.png", import.meta.url));
const output = fileURLToPath(new URL("../public/kejetia-logo-square-112.webp", import.meta.url));

if (!existsSync(source)) {
  throw new Error("Required square brand source is missing: public/kejetia-logo-square-512.png");
}

// Preserve the source artwork and generate an appropriately sized storefront mark.
await sharp(source)
  .resize(112, 112, { fit: "contain" })
  .webp({ quality: 82, effort: 5 })
  .toFile(output);

process.stdout.write("Generated public/kejetia-logo-square-112.webp (112x112)\n");

// Generate responsive horizontal logo variants from the approved original artwork.
// Prefer the original upload name when present, but fall back to the canonical original
// logo retained in the repository. This keeps clean builds working if the legacy file
// with a colon in its name has been removed.
const horizontalCandidates = [
  // Canonical source retained on main; prefer it when available.
  "../public/kejetia-market-horizontal-source.JPG",
  "../public/public:kejetia-onlinemall-original-logo.PNG",
  "../public/kejetia-market-original-logo.JPG",
  // Current approved horizontal artwork retained after legacy source cleanup.
  "../public/kejetia-onlinemall-logo.PNG",
  // Last-resort fallback: reuse a generated logo if only those outputs remain.
  "../public/kejetia-market-logo-1140.webp",
  "../public/kejetia-market-logo-760.webp",
].map((path) => fileURLToPath(new URL(path, import.meta.url)));
const horizontalSource = horizontalCandidates.find((path) => existsSync(path));

if (!horizontalSource) {
  throw new Error(
    "No horizontal brand source found. Expected the legacy original logo or public/kejetia-onlinemall-logo.PNG.",
  );
}

const horizontalSourceBuffer = await sharp(horizontalSource).toBuffer();

const horizontalOutputs = [240, 380, 480, 760, 1140].map((width) => ({
  width,
  output: fileURLToPath(new URL(`../public/kejetia-market-logo-${width}.webp`, import.meta.url)),
}));

for (const variant of horizontalOutputs) {
  await sharp(horizontalSourceBuffer)
    .resize({ width: variant.width, withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
    // Favor visual fidelity: high-quality WebP with full effort and no chroma subsampling.
    // Use maximum lossy WebP quality to prioritize visual fidelity over file size.
    .webp({ quality: 100, effort: 6, smartSubsample: false })
    .toFile(variant.output);
}

process.stdout.write(
  "Generated responsive horizontal Kejetia Online Mall WebP logos (240px, 380px, 480px, 760px and 1140px wide)\n",
);
