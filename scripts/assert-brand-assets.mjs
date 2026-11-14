import sharp from "sharp";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../public/kejetia-logo-square-512.png", import.meta.url));
const output = fileURLToPath(new URL("../public/kejetia-logo-square-112.webp", import.meta.url));

const [sourceInfo, outputInfo, sourceMetadata, outputMetadata] = await Promise.all([
  stat(source),
  stat(output),
  sharp(source).metadata(),
  sharp(output).metadata()
]);

if (!sourceInfo.isFile()) throw new Error("Original Kejetia logo is not a file.");
if (sourceMetadata.format !== "png" || sourceMetadata.width !== 512 || sourceMetadata.height !== 512) {
  throw new Error(`Original logo must be a valid 512x512 PNG; received ${sourceMetadata.format ?? "unknown"} ${sourceMetadata.width ?? "?"}x${sourceMetadata.height ?? "?"}.`);
}
if (!outputInfo.isFile()) throw new Error("Generated storefront logo is not a file.");
if (outputMetadata.format !== "webp" || outputMetadata.width !== 112 || outputMetadata.height !== 112) {
  throw new Error(`Generated storefront logo must be a valid 112x112 WebP; received ${outputMetadata.format ?? "unknown"} ${outputMetadata.width ?? "?"}x${outputMetadata.height ?? "?"}.`);
}
if (outputInfo.size > 25 * 1024) {
  throw new Error(`Generated storefront WebP is unexpectedly large: ${outputInfo.size} bytes`);
}
process.stdout.write(`Verified source PNG and generated storefront WebP: ${sourceInfo.size} / ${outputInfo.size} bytes\n`);
