import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workspaceMenu = readFileSync(new URL("../src/components/WorkspaceMenuContent.tsx", import.meta.url), "utf8");
const bootstrap = readFileSync(new URL("../src/components/DisplayPreferencesBootstrap.tsx", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const displayPage = readFileSync(new URL("../src/app/settings/display-accessibility/page.tsx", import.meta.url), "utf8");
const themeStyles = readFileSync(new URL("../src/app/display-preferences.css", import.meta.url), "utf8");

test("workspace Settings exposes the display and accessibility preferences clearly", () => {
  assert.match(workspaceMenu, /label: "Display & accessibility", href: "\/settings\/display-accessibility"/);
  assert.match(displayPage, /value:"light",label:"Light"/);
  assert.match(displayPage, /value:"dark",label:"Dark"/);
  assert.match(displayPage, /value:"system",label:"System"/);
});

test("saved dark display mode has site-wide styling and is loaded by the root layout", () => {
  assert.match(layout, /import "\.\/display-preferences\.css";/);
  assert.match(layout, /<DisplayPreferencesBootstrap \/>/);
  assert.match(bootstrap, /km-screen-reader/);
  assert.match(themeStyles, /html\[data-km-display="dark"\]/);
  assert.match(themeStyles, /body/);
});
