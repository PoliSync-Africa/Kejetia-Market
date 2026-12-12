import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(".next/prerender-manifest.json", "utf8"));
const routes = manifest.routes ?? {};
const requiredDynamicRoutes = [
  "/",
  "/account",
  "/advertiser/signup",
  "/forgot-password",
  "/reset-password",
  "/settings/security",
  "/settings/mfa",
  "/account/mfa",
  "/seller/onboarding",
  "/super-admin/login",
  "/verify-email"
];

const prerenderedRoutes = requiredDynamicRoutes.filter((route) => Object.hasOwn(routes, route));
assert.deepEqual(
  prerenderedRoutes,
  [],
  `Nonce-CSP interactive routes must be rendered on demand, but these routes were prerendered: ${prerenderedRoutes.join(", ")}`
);
console.log(`CSP rendering check passed for ${requiredDynamicRoutes.length} interactive routes.`);
