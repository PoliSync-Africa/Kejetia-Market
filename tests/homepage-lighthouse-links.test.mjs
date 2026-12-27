import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8") + "\n" + readFileSync(new URL("../src/components/MarketplaceFooter.tsx", import.meta.url), "utf8");

test("homepage advertising link has descriptive text and hides its decorative icon", () => {
  assert.match(
    home,
    /<Link href="\/advertise">View all advertising options <ArrowRight size=\{13\} aria-hidden="true" \/><\/Link>/,
    "the advertising link should describe its destination and hide the decorative arrow from assistive technology",
  );
  assert.doesNotMatch(
    home,
    /<Link href="\/advertise">View all <ArrowRight/,
    "avoid ambiguous 'View all' link text",
  );
});

test("homepage social links expose descriptive text to crawlers as well as assistive technology", () => {
  assert.match(home, /aria-label="WhatsApp support"[^>]*><SocialBrandIcon brand="whatsapp" size=\{20\} \/><span className="kejetia-visually-hidden">WhatsApp support<\/span>/);
  assert.match(home, /aria-label="TikTok"[^>]*><SocialBrandIcon brand="tiktok" size=\{20\} \/><span className="kejetia-visually-hidden">Kejetia Online Mall on TikTok<\/span>/);
});
