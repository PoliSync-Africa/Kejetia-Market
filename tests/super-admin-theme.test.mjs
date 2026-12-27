import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("all Super Admin routes use the light administration workspace, not the retired black theme", async () => {
  const layout = await read("src/app/super-admin/layout.tsx");
  const css = await read("src/app/globals.css");
  assert.match(layout, /className="kj-admin-workspace"/);
  assert.doesNotMatch(layout, /super-admin-premium-theme/);
  // The retired theme rules stay in globals.css but no longer apply to any route.
  assert.match(css, /--sa-premium-bg:\s*#080b0f/);
  assert.match(css, /--sa-premium-text:\s*#ffffff/);
  // Keep this contract aligned with Kejetia's current brand-orange token.
  assert.match(css, /--sa-premium-orange:\s*#f36f21/i);
  assert.match(css, /--sa-premium-green:\s*#22c878/);
  assert.match(css, /Secure entry, MFA and provisioning screens share the same dark surfaces/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});


test("delivery tracking details and MFA recovery codes retain readable contrast", async () => {
  const css = await read("src/app/globals.css");
  const deliveryPanel = await read("src/app/super-admin/delivery-tracking/DeliveryTrackingPanel.tsx");
  const mfaSetup = await read("src/app/super-admin/mfa/setup/page.tsx");

  assert.match(deliveryPanel, /tracking-details-/);
  assert.match(deliveryPanel, /background: "var\(--background, #fff\)"/);
  assert.match(css, /tr\[id\^="tracking-details-"\] > td/);
  assert.match(css, /tr\[id\^="tracking-details-"\] > td :is\(section,article,div\[style\*="background: var\(--background"\]/);
  assert.match(css, /tr\[id\^="tracking-details-"\] > td\s*:is\(p,\s*small,\s*span,\s*div,\s*li\):not\(\[style\*="background"\]\)\s*\{\s*color: #d7dfe8 !important/);
  assert.match(deliveryPanel, /background: "#dcfce7", color: "#166534"/);
  assert.match(deliveryPanel, /background: "#dbeafe", color: "#1d4ed8"/);
  assert.match(deliveryPanel, /background: "#fff7ed", color: "#9a3412"/);
  assert.match(css, /ol,ul\) > li > span\[style\*="background: var\(--surface"\]/);
  assert.match(mfaSetup, /background: "#f5f6f3"/);
  assert.match(mfaSetup, /background: "#fff8e8"/);
  assert.match(css, /div\[style\*="background: #fff8e8"\]/);
  assert.match(css, /app-page > section code\[style\*="background: #f5f6f3"\]/);
});
