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

// Generate responsive horizontal logo variants from the committed full horizontal logo artwork.
// Keep these files build-generated so the source logo remains untouched.
const horizontalSource = fileURLToPath(new URL("../public/kejetia-market-full-logo.png", import.meta.url));
// Generate responsive horizontal logo variants from the committed rebranded artwork.
// The filename intentionally contains a colon; it is a literal filename in public/.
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
    .webp({ quality: 92, effort: 6, smartSubsample: false })
    .toFile(variant.output);
}
process.stdout.write("Generated high-quality responsive horizontal Kejetia Market WebP logos (240px, 380px, 480px, 760px and 1140px wide)\n");

process.stdout.write(
  "Generated responsive horizontal Kejetia Online Mall WebP logos (240px, 380px, 480px, 760px and 1140px wide)\n",
);
