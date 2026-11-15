import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/pro-storefront.css", import.meta.url), "utf8");
const footerSelector = "footer,\nfooter.footer-modern,\n.footer-modern,\n.footer-modern footer";

test("storefront footer has one authoritative brand rule", () => {
  assert.equal(css.split(footerSelector).length - 1, 1);
  assert.match(css, /Final brand refinement: near-black footer/);
  assert.match(css, /background: #080808 !important/);
  assert.match(css, /border-top: 4px solid var\(--brand-orange\) !important/);
  assert.doesNotMatch(css, /#087443|#056337|background: #191715 !important/);
});
