import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const layout = read("../src/app/layout.tsx");
const routeAwareUi = read("../src/components/RouteAwareWorkspaceUi.tsx");
const workspaceMenu = read("../src/components/GlobalWorkspaceMenu.tsx");
const visitorPrompt = read("../src/components/VisitorSignInPrompt.tsx");
const homepage = read("../src/app/HomePageClient.tsx");
const nextConfig = read("../next.config.ts");
const marketplaceImage = read("../src/components/MarketplaceImage.tsx");

test("storefront does not eagerly render internal workspace UI", () => {
  assert.match(layout, /RouteAwareWorkspaceUi/);
  assert.doesNotMatch(layout, /import GlobalWorkspaceMenu from/);
  assert.doesNotMatch(layout, /import VisitorSignInPrompt from/);
  assert.match(routeAwareUi, /dynamic\(\(\) => import\("\.\/GlobalWorkspaceMenu"\)\)/);
  assert.match(routeAwareUi, /dynamic\(\(\) => import\("\.\/VisitorSignInPrompt"\)\)/);
  assert.match(routeAwareUi, /if \(pathname === "\/"\) return null/);
});

test("global account UI avoids duplicate homepage session checks", () => {
  assert.match(workspaceMenu, /if \(pathname === "\/"\) return/);
  assert.match(visitorPrompt, /if \(pathname === "\/"\) return/);
});

test("category rail animation respects visibility and reduced motion", () => {
  assert.match(homepage, /prefers-reduced-motion: reduce/);
  assert.match(homepage, /new IntersectionObserver/);
  assert.match(homepage, /document\.visibilityState !== "visible"/);
  assert.match(homepage, /}, 50\)/);
});

test("promotion carousel does not auto-rotate off-screen or for reduced motion", () => {
  assert.match(homepage, /const stage = document\.querySelector<HTMLElement>\("\.promo-ad-stage"\)/);
  assert.match(homepage, /if \(motionPreference\.matches\) return/);
  assert.match(homepage, /if \(!visible \|\| document\.visibilityState !== "visible" \|\| motionPreference\.matches/);
});

test("approved public R2 product images can use Next.js image optimization", () => {
  assert.match(nextConfig, /process\.env\.R2_PUBLIC_URL/);
  assert.match(nextConfig, /remotePatterns/);
  assert.match(nextConfig, /NEXT_PUBLIC_R2_PUBLIC_URL: process\.env\.R2_PUBLIC_URL/);
  assert.match(marketplaceImage, /imageUrl\.origin === r2Origin/);
  assert.match(marketplaceImage, /unoptimized=\{isRemoteImage && !canOptimizeRemoteImage\}/);
  assert.match(marketplaceImage, /sizes = "\(max-width: 640px\) 45vw, 300px"/);
  assert.match(marketplaceImage, /sizes=\{sizes\}/);
});
