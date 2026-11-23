import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const output = fileURLToPath(new URL("../public/kejetia-logo-square-112.webp", import.meta.url));
const info = await stat(output);
if (!info.isFile()) throw new Error("Generated storefront logo is not a file.");
if (info.size > 25 * 1024) {
  throw new Error(`Generated storefront WebP is unexpectedly large: ${info.size} bytes`);
}
process.stdout.write(`Verified generated storefront WebP: ${info.size} bytes\n`);


for (const width of [240, 380, 480, 760, 1140]) {
  const horizontal = fileURLToPath(new URL(`../public/kejetia-market-logo-${width}.webp`, import.meta.url));
  const horizontalInfo = await stat(horizontal);
  if (!horizontalInfo.isFile()) throw new Error(`Generated ${width}px horizontal logo is not a file.`);
  if (horizontalInfo.size > 160 * 1024) {
    throw new Error(`Generated ${width}px horizontal logo is unexpectedly large: ${horizontalInfo.size} bytes`);
  }
  process.stdout.write(`Verified ${width}px horizontal logo: ${horizontalInfo.size} bytes\n`);
}
