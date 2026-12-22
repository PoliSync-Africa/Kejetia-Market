import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collectComplaintEvidenceKeys, collectPrivateSellerDocumentKeys } from "../src/lib/seller-private-document-keys.mjs";

const OWNER = "0123456789abcdef01234567";
const OTHER_OWNER = "89abcdef0123456701234567";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("collects and deduplicates only the deleting seller's private document keys", () => {
  const front = `seller-verification/${OWNER}/ghana-card-front-abc.webp`;
  const back = `seller-verification/${OWNER}/ghana-card-back-def.webp`;
  const passport = `seller-verification/${OWNER}/passport-photo-ghi.webp`;
  const business = `business-documents/${OWNER}/business-document-jkl.pdf`;

  const result = collectPrivateSellerDocumentKeys({
    ghanaCardFrontKey: front,
    ghanaCardBackKey: back,
    passportPhotoKey: passport,
    businessDocumentKeys: [business, business],
    identityDocumentKeys: { ghanaCardFrontKey: front },
    identityDocuments: { cardFront: back },
  }, OWNER);

  assert.deepEqual(result.keys.sort(), [front, back, passport, business].sort());
  assert.deepEqual(result.unsafeKeys, []);
});

test("flags unscoped, cross-account and malformed document references instead of silently ignoring them", () => {
  const owned = `seller-verification/${OWNER}/ghana-card-front-abc.webp`;
  const foreign = `seller-verification/${OTHER_OWNER}/ghana-card-back-def.webp`;
  const legacyUnscoped = "seller-verification/pending/card-front-legacy.webp";
  const pathTraversal = `seller-verification/${OWNER}/../other-account/private.webp`;
  const publicUrl = "https://example.com/identity-document.png";

  const result = collectPrivateSellerDocumentKeys({
    ghanaCardFrontKey: owned,
    ghanaCardBackKey: foreign,
    passportPhotoKey: legacyUnscoped,
    businessDocumentKeys: [pathTraversal, publicUrl],
  }, OWNER);

  assert.deepEqual(result.keys, [owned]);
  assert.deepEqual(
    result.unsafeKeys.sort(),
    [foreign, legacyUnscoped, pathTraversal, publicUrl].sort(),
  );
});

test("missing profile or a profile with only boolean receipt flags has no object keys", () => {
  assert.deepEqual(collectPrivateSellerDocumentKeys(null, OWNER), { keys: [], unsafeKeys: [] });
  assert.deepEqual(collectPrivateSellerDocumentKeys({
    identityDocuments: { ghanaCardFront: true, ghanaCardBack: true, passportPhoto: false },
  }, OWNER), { keys: [], unsafeKeys: [] });
});

test("scheduled deletion removes owned private objects before it deletes seller profile metadata", () => {
  const route = read("../src/app/api/cron/purge-scheduled-account-deletions/route.ts");
  const collectAt = route.indexOf("collectPrivateSellerDocumentKeys(");
  const deleteAt = route.indexOf("new DeleteObjectCommand");
  const anonymizeAt = route.indexOf("const anonymizedEmail");
  const profileDeleteAt = route.indexOf('db.collection("seller_profiles").deleteMany');

  assert.notEqual(collectAt, -1);
  assert.notEqual(deleteAt, -1);
  assert.notEqual(anonymizeAt, -1);
  assert.notEqual(profileDeleteAt, -1);
  assert.ok(collectAt < deleteAt, "document references must be read before object deletion");
  assert.ok(deleteAt < anonymizeAt, "private objects must be deleted before account anonymization");
  assert.ok(anonymizeAt < profileDeleteAt, "profile metadata must be removed only after successful object cleanup");
  assert.match(route, /R2_PRIVATE_BUCKET_NAME/);
  assert.match(route, /Promise\.allSettled/);
  assert.match(route, /private_document_key_unscoped/);
  assert.match(route, /private_document_storage_not_configured/);
  assert.match(route, /private_document_deletion_failed/);
  assert.match(route, /collection\("job_cv_files"\)/);
  assert.match(route, /jobs-cv\//);
  assert.match(route, /private_cv_key_unscoped/);
  assert.match(route, /KEJETIA_OFFICIAL_EMPLOYER_USER_ID/);
  assert.match(route, /protected_official_employer_account/);
  assert.match(route, /collection\("job_applications"\)\.deleteMany/);
});

test("account deletion removes only the complaint photos the deleted person uploaded", () => {
  const mine = `complaint-evidence/${OWNER}/a1.jpg`;
  const keys = collectComplaintEvidenceKeys([
    { evidenceKeys: [mine, mine, `complaint-evidence/${OTHER_OWNER}/b1.jpg`, `complaint-evidence/${OWNER}/../${OTHER_OWNER}/c.jpg`, `seller-verification/${OWNER}/card.jpg`, 7] },
    { evidenceKeys: "not-a-list" },
    null,
  ], OWNER);
  assert.deepEqual(keys, [mine]);
  assert.deepEqual(collectComplaintEvidenceKeys(undefined, OWNER), []);

  const route = read("../src/app/api/cron/purge-scheduled-account-deletions/route.ts");
  assert.ok(route.indexOf("collectComplaintEvidenceKeys(") < route.indexOf("new DeleteObjectCommand"));
  assert.match(route, /evidenceKeys: \[\], evidenceRemovedAt: now/);
});
