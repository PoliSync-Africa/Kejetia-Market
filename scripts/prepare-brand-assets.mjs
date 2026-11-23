import sharp from "sharp";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../public/kejetia-logo-square-512.png", import.meta.url));
const output = fileURLToPath(new URL("../public/kejetia-logo-square-112.webp", import.meta.url));

// Preserve the source artwork and generate an appropriately sized storefront mark.
await sharp(source)
  .resize(112, 112, { fit: "contain" })
  .webp({ quality: 82, effort: 5 })
  .toFile(output);

process.stdout.write("Generated public/kejetia-logo-square-112.webp (112x112)\n");

// Generate responsive horizontal logo variants from the approved original artwork.
// The source filename contains a colon; it is a literal filename in public/.
const horizontalSource = fileURLToPath(
  new URL("../public/public:kejetia-onlinemall-original-logo.PNG", import.meta.url),
);
const horizontalOutputs = [240, 380, 480, 760, 1140].map((width) => ({
  width,
  output: fileURLToPath(new URL(`../public/kejetia-market-logo-${width}.webp`, import.meta.url)),
}));

for (const variant of horizontalOutputs) {
  await sharp(horizontalSource)
    .resize({ width: variant.width, withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
    // Favor visual fidelity: high-quality WebP with full effort and no chroma subsampling.
    // Use maximum lossy WebP quality to prioritize visual fidelity over file size.
    .webp({ quality: 100, effort: 6, smartSubsample: false })
    .toFile(variant.output);
}

process.stdout.write(
  "Generated responsive horizontal Kejetia Online Mall WebP logos (240px, 380px, 480px, 760px and 1140px wide)\n",
);
