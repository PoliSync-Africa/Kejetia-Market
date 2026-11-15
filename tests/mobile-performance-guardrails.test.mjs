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
  assert.match(routeAwareUi, /dynamic\(\(\) => import\("\.\/VisitorSignInPrompt"\)\)/);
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

test("category rail animation respects visibility and reduced motion", () => {
  assert.match(homepage, /prefers-reduced-motion: reduce/);
  assert.match(homepage, /new IntersectionObserver/);
  assert.match(homepage, /document\.visibilityState !== "visible"/);
  assert.match(homepage, /scrollLeft \+= 0\.6/);
  assert.match(globalStyles, /\.category-rail-track\{[^}]*scroll-snap-type:none/);
  assert.doesNotMatch(globalStyles, /\.category-rail-track\{[^}]*scroll-snap-type:x mandatory/);
  assert.match(globalStyles, /\.category-rail-card,[\s\S]*?color: #ffffff !important/);
  assert.match(globalStyles, /\.button-primary,[\s\S]*?color: #ffffff !important/);
  assert.match(homepage, /}, 100\)/);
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

test("homepage remote images are resized by the source CDN", () => {
  assert.match(homepage, /<picture><source media="\(max-width: 768px\)" sizes="90vw" srcSet="https:\/\/images\.unsplash\.com\/photo-1441986300917-64674bd600d8\?auto=format&fit=crop&w=320&h=220&q=45 320w,[\s\S]*?640w"[\s\S]*?<Image src="https:\/\/images\.unsplash\.com\/photo-1441986300917-64674bd600d8\?auto=format&fit=crop&w=640&h=390&q=50"[^>]*priority fetchPriority="high" unoptimized \/><\/picture>/);
  assert.match(homepage, /<picture><source sizes="\(max-width: 768px\) 90vw, 360px" srcSet="https:\/\/images\.unsplash\.com\/photo-1542838132-92c53300491e\?auto=format&fit=crop&w=240&h=180&q=38 240w,[\s\S]*?480w"[\s\S]*?<Image src="https:\/\/images\.unsplash\.com\/photo-1542838132-92c53300491e\?auto=format&fit=crop&w=360&h=270&q=40"[^>]*loading="lazy" unoptimized \/><\/picture>/);
  assert.match(homepage, /photo-1523275335684-37898b6baf30\?auto=format&fit=crop&w=640&h=640&q=55"[^>]*unoptimized/);
});
