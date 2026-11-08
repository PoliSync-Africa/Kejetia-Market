import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("shared Kejetia brand lockup uses the official artwork on a white bordered card", () => {
  const component = read("../src/components/BrandLogo.tsx");
  const css = read("../src/app/globals.css");
  assert.match(component, /src="\/kejetia-market-original-logo\.PNG"/);
  assert.match(component, /className=\{\x60kejetia-brand-card/);
  assert.match(css, /\.kejetia-brand-card\s*\{[^}]*background:\s*#fff/s);
  assert.match(css, /\.kejetia-brand-card\s*\{[^}]*border:\s*1px solid/s);
  assert.match(css, /\.kejetia-brand-card\s*\{[^}]*border-radius:/s);
});

test("standalone customer views share the same official Kejetia brand component", () => {
  for (const path of [
    "../src/app/cart/page.tsx",
    "../src/app/orders/page.tsx",
    "../src/app/account/page.tsx",
    "../src/app/profile/[id]/page.tsx",
  ]) {
    assert.match(read(path), /import BrandLogo from "@\/components\/BrandLogo"/, path);
    assert.match(read(path), /<BrandLogo priority \/>/, path);
  }
  assert.match(read("../src/app/page.tsx"), /brand-logo-link[^"]*kejetia-brand-card/);
});
