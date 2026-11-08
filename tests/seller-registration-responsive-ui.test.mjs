import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/seller-registration-responsive.css", import.meta.url), "utf8");
const wizard = readFileSync(new URL("../src/app/seller/onboarding/page.tsx", import.meta.url), "utf8");
const signup = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");

test("seller registration responsive styles load after global typography", () => {
  const typography = layout.indexOf('import "./platform-typography.css";');
  const sellerStyles = layout.indexOf('import "./seller-registration-responsive.css";');
  assert.ok(typography >= 0);
  assert.ok(sellerStyles > typography);
  assert.match(styles, /@media \(max-width: 640px\)/);
  assert.match(styles, /@media \(max-width: 380px\)/);
  assert.match(styles, /input:focus-visible/);
  assert.match(styles, /prefers-reduced-motion/);
});

test("seller onboarding progress reaches 100 percent on the final step", () => {
  assert.match(wizard, /const stepPercent = Math\.round\(\(step \/ \(STEPS\.length - 1\)\) \* 100\)/);
  assert.equal(Math.round((0 / (6 - 1)) * 100), 0, "progress starts at 0% on the first page");
  assert.equal(Math.round(((6 - 1) / (6 - 1)) * 100), 100, "progress reaches 100% on the final page");
});

test("seller age validation uses UTC calendar dates consistently", () => {
  assert.match(signup, /const todayUtc = new Date\(Date\.UTC\(today\.getUTCFullYear\(\), today\.getUTCMonth\(\), today\.getUTCDate\(\)\)\)/);
  assert.match(signup, /todayUtc\.getUTCFullYear\(\) - birth\.getUTCFullYear\(\)/);
});
