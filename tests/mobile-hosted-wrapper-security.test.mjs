import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const android = read("../mobile/android/app/src/main/java/com/polisync/kejetiamarket/MainActivity.java");
const manifest = read("../mobile/android/app/src/main/AndroidManifest.xml");
const networkConfig = read("../mobile/android/app/src/main/res/xml/network_security_config.xml");
const ios = read("../mobile/ios/KejetiaMobile/ContentView.swift");
const plist = read("../mobile/ios/Info.plist");

test("Android hosted wrapper restricts in-app navigation to exact HTTPS Kejetia hosts", () => {
  assert.match(android, /https:\/\/kejetiaonlinemall\.com\//);
  assert.match(android, /PRIMARY_HOST\.equalsIgnoreCase\(host\) \|\| WWW_HOST\.equalsIgnoreCase\(host\)/);
  assert.match(android, /port != -1 && port != 443/);
  assert.match(android, /!"https"\.equalsIgnoreCase\(uri\.getScheme\(\)\)/);
  assert.match(android, /handler\.cancel\(\)/, "TLS certificate failures must be rejected");
  assert.match(android, /MIXED_CONTENT_NEVER_ALLOW/);
  assert.match(android, /setAllowFileAccess\(false\)/);
  assert.match(android, /setAllowContentAccess\(true\)/);
  assert.match(android, /ACTION_OPEN_DOCUMENT/);
  assert.match(android, /onGeolocationPermissionsShowPrompt/);
  assert.match(android, /REQUEST_LOCATION_PERMISSION/);
  assert.match(android, /onShowFileChooser/);
  assert.match(android, /if \(!isKejetiaHost\(pageUri\)\)/, "file picker must only be opened for an allowlisted page origin");
  assert.match(android, /pendingFileChooserOrigin = pageUri\.getScheme\(\)/);
  assert.match(android, /isSameAllowedOrigin\(pendingFileChooserOrigin, currentUri\)/, "picker results must not be returned after an origin change");
  assert.match(android, /isAllowedUploadUri\(candidate\)/, "each selected URI must be validated");
  assert.match(android, /!"content"\.equalsIgnoreCase\(uri\.getScheme\(\)\)/);
  assert.match(android, /normalizedType\.startsWith\("image\/"\) \|\| normalizedType\.startsWith\("video\/"\)/);
  assert.match(android, /types.add\("image\/\*"\)/);
  assert.doesNotMatch(android, /addJavascriptInterface\s*\(/);
});

test("Android manifest disables cleartext and backup", () => {
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(networkConfig, /cleartextTrafficPermitted="false"/);
});

test("iOS hosted wrapper uses a strict HTTPS host allowlist and safe external schemes", () => {
  assert.match(ios, /url\.scheme\?\.lowercased\(\) == "https"/);
  assert.match(ios, /allowedHosts\.contains\(host\)/);
  assert.match(ios, /url\.port == nil \|\| url\.port == 443/);
  assert.match(ios, /\["https", "mailto", "tel"\]/);
  assert.match(ios, /decisionHandler\(\.cancel\)/);
  assert.doesNotMatch(ios, /addScriptMessageHandler/);
  assert.match(plist, /NSAllowsArbitraryLoads<\/key>\s*<false\/>/);
  assert.match(plist, /NSLocationWhenInUseUsageDescription/);
});
