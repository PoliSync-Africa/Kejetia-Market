import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateComplaint, complaintStatusChange, MAX_OPEN_COMPLAINTS } from "../src/lib/complaints.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const story = "I paid GHS 80 by mobile money yesterday but the promotion still shows unpaid.";

test("a payment complaint needs the payment reference as evidence", () => {
  assert.equal(validateComplaint({ category: "payment_not_confirmed", description: story }).ok, false);
  const ok = validateComplaint({ category: "payment_not_confirmed", description: story, paymentReference: "KMADPS_abc_1" });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.paymentReference, "KMADPS_abc_1");
});

test("a report about a seller, listing or message must say who or what it is about", () => {
  for (const category of ["suspicious_seller", "suspicious_listing", "message_abuse"]) {
    assert.equal(validateComplaint({ category, description: story }).ok, false, category);
    assert.equal(validateComplaint({ category, description: story, subject: "Shop: Adom Phones, 0241234567" }).ok, true, category);
  }
  assert.equal(validateComplaint({ category: "other", description: story }).ok, true);
  assert.equal(validateComplaint({ category: "other", description: "too short" }).ok, false);
  assert.equal(validateComplaint({ category: "unknown", description: story }).ok, false);
});

test("complaints move submitted -> under review -> resolved or dismissed, with a note the user sees", () => {
  assert.equal(complaintStatusChange("submitted", "under_review", "We are checking your receipt.").ok, true);
  assert.equal(complaintStatusChange("under_review", "resolved", "Payment confirmed; promotion is live.").ok, true);
  assert.equal(complaintStatusChange("under_review", "submitted", "Moving it back to the start.").ok, false);
  assert.equal(complaintStatusChange("resolved", "under_review", "Reopening this complaint again.").ok, false);
  assert.equal(complaintStatusChange("dismissed", "resolved", "Changing a closed complaint.").ok, false);
  assert.equal(complaintStatusChange("submitted", "resolved", "ok").ok, false);
});

test("users file complaints only for themselves and are limited while complaints wait", () => {
  const route = read("../src/app/api/account/complaints/route.ts");
  assert.equal(MAX_OPEN_COMPLAINTS, 5);
  assert.match(route, /getCurrentUser\(\)/);
  assert.match(route, /reporterId: user\._id/);
  assert.match(route, /MAX_OPEN_COMPLAINTS/);
  assert.match(route, /advertiserUserId: user\._id/, "a linked promotion must belong to the person reporting");
  assert.match(route, /readJsonObjectLimited/);
});

test("only a Super Admin with recent MFA reviews complaints, traces accounts and applies sanctions", () => {
  for (const path of ["../src/app/api/super-admin/complaints/route.ts", "../src/app/api/super-admin/accounts/activity/route.ts", "../src/app/api/super-admin/accounts/route.ts"]) {
    const route = read(path);
    assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/, path);
    assert.match(route, /admin_audit_log/, path + " must leave an audit record");
  }
});

test("an advertising freeze stops new promotions and payments and pauses running ones", () => {
  const accounts = read("../src/app/api/super-admin/accounts/route.ts");
  assert.match(accounts, /"freeze_ads"/);
  assert.match(accounts, /"unfreeze_ads"/);
  assert.match(accounts, /statusBeforeFreeze/);
  for (const path of ["../src/app/api/advertising/campaigns/route.ts", "../src/app/api/advertising/campaigns/[id]/route.ts", "../src/app/api/advertising/payments/initialize/route.ts"]) {
    assert.match(read(path), /isAdvertisingFrozen\(db, user\._id\)/, path);
  }
});
