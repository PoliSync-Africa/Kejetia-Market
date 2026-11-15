import sharp from "sharp";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../public/kejetia-logo-square-512.png", import.meta.url));
const output = fileURLToPath(new URL("../public/kejetia-logo-square-112.webp", import.meta.url));

// Preserve the original artwork and PNG. Generate a small, same-artwork WebP
// for the 56px storefront mark so the header can stay independent of the
// Next.js image optimizer while avoiding a 512px PNG download on every visit.
await sharp(source)
  .resize(112, 112, { fit: "contain" })
  .webp({ quality: 82, effort: 5 })
  .toFile(output);

process.stdout.write("Generated public/kejetia-logo-square-112.webp (112x112)\n");


// Generate responsive horizontal logo variants from the original approved artwork.
// Keep these files build-generated so the source logo remains untouched.
const horizontalSource = fileURLToPath(new URL("../public/kejetia-market-original-logo.JPG", import.meta.url));
const horizontalOutputs = [
  { width: 240, output: fileURLToPath(new URL("../public/kejetia-market-logo-240.webp", import.meta.url)) },
  { width: 380, output: fileURLToPath(new URL("../public/kejetia-market-logo-380.webp", import.meta.url)) },
];
for (const variant of horizontalOutputs) {
  await sharp(horizontalSource)
    .resize({ width: variant.width, withoutEnlargement: true })
    .webp({ quality: 78, effort: 5 })
    .toFile(variant.output);
}
process.stdout.write("Generated responsive horizontal Kejetia Market WebP logos (240px and 380px wide)\n");
