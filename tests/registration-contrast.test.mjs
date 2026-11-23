import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("registration footers and support links retain high-contrast white text", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /\.account-auth-wallpaper \.seller-registration-footnote[\s\S]*?color:\s*#fff\s*!important;/i);
  assert.match(styles, /\.account-auth-wallpaper \.seller-registration-links a[\s\S]*?text-decoration-color:\s*#fff\s*!important;/i);
});

test("registration form controls use readable black text on white backgrounds", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /\.account-auth-wallpaper \.account-card input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="file"\]\)[\s\S]*?color:\s*#000\s*!important;/i);
  assert.match(styles, /\.account-auth-wallpaper \.account-card input::placeholder[\s\S]*?color:\s*#333\s*!important;/i);
});
