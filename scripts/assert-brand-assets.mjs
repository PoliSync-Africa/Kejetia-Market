import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const output = fileURLToPath(new URL("../public/kejetia-logo-square-112.webp", import.meta.url));
const info = await stat(output);
if (!info.isFile()) throw new Error("Generated storefront logo is not a file.");
if (info.size > 25 * 1024) {
  throw new Error(`Generated storefront WebP is unexpectedly large: ${info.size} bytes`);
}
process.stdout.write(`Verified generated storefront WebP: ${info.size} bytes\n`);
