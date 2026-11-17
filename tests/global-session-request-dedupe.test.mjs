import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const layout = read("../src/app/layout.tsx");
const routeAwareUi = read("../src/components/RouteAwareWorkspaceUi.tsx");
const workspaceMenu = read("../src/components/GlobalWorkspaceMenu.tsx");
const visitorPrompt = read("../src/components/VisitorSignInPrompt.tsx");
const homepage = read("../src/app/HomePageClient.tsx");
const marketplaceImage = read("../src/components/MarketplaceImage.tsx");
const globalStyles = read("../src/app/globals.css");

test("storefront does not eagerly render internal workspace UI", () => {
  assert.match(layout, /RouteAwareWorkspaceUi/);
  assert.doesNotMatch(layout, /import GlobalWorkspaceMenu from/);
  assert.doesNotMatch(layout, /import VisitorSignInPrompt from/);
  assert.match(routeAwareUi, /dynamic\(\(\) => import\("\.\/GlobalWorkspaceMenu"\)\)/);
  assert.match(homepage, /import VisitorSignInPrompt from "@\/components\/VisitorSignInPrompt"/);
  assert.match(homepage, /<VisitorSignInPrompt sessionState=/);
  assert.match(routeAwareUi, /if \(pathname === "\/"\) return null/);
});

test("global account UI shares one session lookup and skips global checks on the homepage", () => {
  assert.match(routeAwareUi, /if \(pathname === "\/"\) return/);
  assert.match(routeAwareUi, /fetch\("\/api\/auth\/me"/);
  assert.match(routeAwareUi, /fetch\("\/api\/super-admin\/auth\/me"/);
  assert.match(routeAwareUi, /Promise\.all\(/);
  assert.doesNotMatch(workspaceMenu, /fetch\(["']\/api\/auth\/me/);
  assert.doesNotMatch(visitorPrompt, /fetch\(["']\/api\/auth\/me/);
  assert.match(workspaceMenu, /accessMode: AccessMode; staffPermissions: string\[\]/);
  assert.match(visitorPrompt, /sessionState: SessionState/);
});

test("workspace privilege is never inferred from a URL or session lookup failure", () => {
  assert.doesNotMatch(routeAwareUi, /if \(pathname\.startsWith\("\/super-admin"\)\)\s*\{\s*setAccessMode\("super-admin"\)/);
  assert.doesNotMatch(routeAwareUi, /catch \{[\s\S]*?setAccessMode\("super-admin"\)/);
  assert.match(routeAwareUi, /Fail closed: network errors never grant privileged visual access/);
  assert.match(routeAwareUi, /if \(privilegedData\?\.authenticated === true\)/);
});

test("category rail animation respects visibility and reduced motion", () => {
  assert.match(homepage, /prefers-reduced-motion: reduce/);
  assert.match(homepage, /new IntersectionObserver/);
  assert.match(homepage, /document\.visibilityState !== "visible"/);
  assert.match(homepage, /scrollLeft \+= 0\.6/);
  assert.match(globalStyles, /\.category-rail-track\{[^}]*scroll-snap-type:none/);
  assert.doesNotMatch(globalStyles, /\.category-rail-track\{[^}]*scroll-snap-type:x mandatory/);
  assert.match(globalStyles, /\.category-rail-card,[\s\S]*?color: #ffffff !important/);
  assert.match(globalStyles, /\.button-primary,[\s\S]*?color: #ffffff !important/);
  assert.match(homepage, /\}, 100\)/);
});

test("promotion carousel does not auto-rotate off-screen or for reduced motion", () => {
  assert.match(homepage, /const stage = document\.querySelector<HTMLElement>\("\.promo-ad-stage"\)/);
  assert.match(homepage, /if \(motionPreference\.matches\) return/);
  assert.match(homepage, /if \(!visible \|\| document\.visibilityState !== "visible" \|\| motionPreference\.matches/);
});

test("remote product images bypass the app server's Next.js image optimizer", () => {
  assert.match(marketplaceImage, /unoptimized=\{isRemoteImage\}/);
  assert.doesNotMatch(marketplaceImage, /canOptimizeRemoteImage/);
  assert.doesNotMatch(marketplaceImage, /NEXT_PUBLIC_R2_PUBLIC_URL/);
  assert.match(marketplaceImage, /imageUrl\.hostname !== "images\.unsplash\.com"/);
  assert.match(marketplaceImage, /imageUrl\.searchParams\.set\("w"/);
  assert.match(marketplaceImage, /sizes = "\(max-width: 640px\) 45vw, 300px"/);
  assert.match(marketplaceImage, /sizes=\{sizes\}/);
});

test("homepage remote images are sized for their rendered dimensions", () => {
  assert.ok(homepage.includes('photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=640&h=390&q=50'));
  assert.ok(homepage.includes('photo-1542838132-92c53300491e?auto=format&fit=crop&w=240&h=180&q=35'));
  assert.ok(homepage.includes('alt="Fresh market produce" width={240} height={180} sizes="220px" quality={35}'));
  assert.ok(homepage.includes('photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=240&h=240&q=45'));
  assert.ok(homepage.includes('alt="Minimal watch product" width={240} height={240} sizes="240px" quality={45}'));
test("homepage resolves guest session but does not render the global workspace menu", () => {
  assert.match(host, /pathname === "\/" && accessMode === "general" && \(/);
  assert.match(host, /pathname !== "\/" && \(/);
  assert.match(workspace, /if \(pathname === "\/"\) return null/);
});

test("floating sign-in appears only on the guest homepage and is hidden on auth or privileged routes", () => {
  assert.match(host, /pathname === "\/" && accessMode === "general" && \(/);
  assert.match(host, /setAccessMode\("super-admin"\)/);
  assert.match(host, /setAccessMode\("staff"\)/);
  for (const route of [
    'pathname === "/account"',
    'pathname === "/signup"',
    'pathname === "/signin"',
    'pathname === "/sign-in"',
    'pathname === "/login"',
    'pathname === "/admin"',
    'pathname.startsWith("/super-admin")',
  ]) {
    assert.ok(prompt.includes(route), `missing floating prompt exclusion: ${route}`);
  }
});
