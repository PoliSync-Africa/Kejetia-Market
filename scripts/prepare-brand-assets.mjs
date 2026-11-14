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
