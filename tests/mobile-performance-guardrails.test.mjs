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
  assert.match(routeAwareUi, /return pathname !== "\/" \?/);
  assert.doesNotMatch(routeAwareUi, /VisitorSignInPrompt/);
  assert.match(workspaceMenu, /if \(pathname === "\/"\) return null/);
});

test("global account UI resolves shared session and only renders floating sign-in on the guest homepage", () => {
  assert.ok(routeAwareUi.includes('if (pathname === "/")'));
  assert.match(routeAwareUi, /fetch\("\/api\/auth\/me"/);
  assert.match(routeAwareUi, /fetch\("\/api\/super-admin\/auth\/me"/);
  assert.match(routeAwareUi, /Promise\.all\(/);
  assert.doesNotMatch(routeAwareUi, /VisitorSignInPrompt/);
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
  assert.ok(homepage.includes("photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&h=675&q=80"));
  assert.ok(homepage.includes("photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1200&h=675&q=80"));
  assert.match(homepage, /sizes="\(max-width: 760px\) 100vw, 50vw"[^>]*unoptimized/, "premium hero images should use responsive sizing");
  const promotionImageElements = [...homepage.matchAll(/<Image\\b[^>]*>/g)]
    .map(([element]) => element)
    .filter((element) => element.includes("campaign-premium-tile") || element.includes("ad.creativeUrl") || element.includes("premiumPromotion"));
  const priorityImages = [...homepage.matchAll(/<Image\\b[^>]*priority=\\{slot === 0\\}[^>]*>/g)]
    .map(([element]) => element);
  assert.ok(priorityImages.length >= 1, "promotion images should conditionally prioritize the first visible slot");
  for (const image of priorityImages) {
    assert.match(image, /priority\\s*=\\s*\\{\\s*slot\\s*===\\s*0\\s*\\}/, "promotion image priority should depend on the first slot");
    assert.match(image, /fetchPriority\\s*=\\s*\\{\\s*slot\\s*===\\s*0\\s*\\?\\s*"high"\\s*:\\s*"auto"\\s*\\}/, "fetch priority should be high only for the first slot");
  }
  assert.ok(homepage.includes('priority={slot === 0}'), "promotion images should conditionally prioritize the first visible slot");
  assert.ok(homepage.includes('fetchPriority={slot === 0 ? "high" : "auto"}'), "remaining promotion images should use normal fetch priority");
  assert.ok(!homepage.includes("photo-1523275335684-37898b6baf30"), "removed demo watch artwork must not return to the homepage");
  assert.ok(homepage.includes("/assets/product-image-placeholder.svg"), "empty promotion slots should use the Kejetia placeholder");
  assert.ok(!homepage.includes("Minimal watch product"), "removed demo watch listing must not return to the homepage");
});
