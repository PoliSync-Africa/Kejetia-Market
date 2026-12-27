import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const applicationsApi = await read("../src/app/api/advertising/applications/route.ts");
const businessSignupApi = await read("../src/app/api/advertiser/signup/route.ts");
const inviteApi = await read("../src/app/api/admin/advertising/invite/route.ts");
const activationApi = await read("../src/app/api/advertiser/activate/route.ts");
const adminAdvertisingPage = await read("../src/app/admin/advertising/page.tsx");
const campaignApi = await read("../src/app/api/advertising/campaigns/route.ts");
const superAdminApi = await read("../src/app/api/super-admin/advertising/route.ts");
const superAdminPanel = await read("../src/app/super-admin/advertising/AdvertisingControlCentre.tsx");
const profileSwitcher = await read("../src/components/AccountProfileSwitcher.tsx");
const advertisePage = await read("../src/app/advertise/AdvertiseClient.tsx");
const campaignPaymentInitialize = await read("../src/app/api/advertising/payments/initialize/route.ts");
const campaignPaymentVerify = await read("../src/app/api/advertising/payments/verify/route.ts");
const campaignMedia = await read("../src/lib/campaign-media.ts");
const paystackWebhook = await read("../src/app/api/payments/paystack/webhook/route.ts");

test("Business Account registration requires an existing signed-in account", () => {
  assert.match(applicationsApi, /if \(!user\).*Sign in to your existing Customer or Vendor Account/s);
  assert.match(businessSignupApi, /if \(!currentUser\).*A Business Account must be linked to your existing Kejetia Market account/s);
});

test("Business Account creation is self-service and sends an idempotent in-app notification", () => {
  assert.match(applicationsApi, /status: "approved"/);
  assert.match(businessSignupApi, /status: "approved"/);
  assert.match(applicationsApi, /business-account-created:/);
  assert.match(businessSignupApi, /business-account-created:/);
  assert.match(applicationsApi, /type: "business_update"/);
  assert.match(businessSignupApi, /type: "business_update"/);
  assert.match(applicationsApi, /Notification persistence is best-effort/);
  assert.match(businessSignupApi, /Notification persistence is best-effort/);
});

test("Campaign submissions still enter review independently of Business Account creation", () => {
  assert.match(campaignApi, /status: "pending_review"/);
  assert.match(campaignApi, /advertiser_applications/);
  assert.match(advertisePage, /each campaign and final price must be approved before payment opens/);
  assert.match(advertisePage, /Campaigns are reviewed separately/);
});

test("Super Admin advertising API remains MFA-protected and exposes Business Account oversight", () => {
  assert.match(superAdminApi, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(superAdminApi, /businessAccounts: \{ items: businessAccountItems \}/);
  assert.match(superAdminApi, /businessAccounts: \{ total: businessAccountTotal, statusCounts: asCounts\(businessAccountStatusCounts\) \}/);
  assert.match(superAdminPanel, /Business Account oversight/);
  assert.match(superAdminPanel, /Business Accounts/);
  assert.match(superAdminPanel, /Vendor Promotions/);
});

test("Ads are reached from the one Kejetia member account, with no buyer/vendor account switch", async () => {
  assert.match(profileSwitcher, /<strong>My account<\/strong>/);
  assert.match(profileSwitcher, /<strong>My listings<\/strong>/);
  assert.doesNotMatch(profileSwitcher, /Customer Account|Vendor Account|Switch to/);
  assert.match(profileSwitcher, /<strong>Ads &amp; promotions<\/strong>/);
  assert.doesNotMatch(profileSwitcher, /advertiser\/signup|Business Account/);
  const nextConfig = await read("../next.config.ts");
  assert.match(nextConfig, /source: "\/advertiser\/signup", destination: "\/advertise"/);
  const sharedMenu = await read("../src/components/WorkspaceMenuContent.tsx");
  const vendorCentre = await read("../src/app/seller/page.tsx");
  const accountPage = await read("../src/app/account/page.tsx");
  assert.doesNotMatch(sharedMenu, /advertiser\/signup|Create business account|Vendor Centre/);
  assert.match(vendorCentre, /<Link href="\/advertise" className="button button-soft">Ads &amp; promotions<\/Link>/);
  assert.match(accountPage, /href="\/advertise"><Megaphone size=\{16\} \/> Ads &amp; promotions<\/Link>/);
  assert.match(advertisePage, /router\.replace\("\/account\?returnTo=%2Fadvertise"\)/);
});

test("Self-service Business Accounts record both ownership fields", () => {
  assert.match(applicationsApi, /userId: user\._id,[\s\S]*?advertiserUserId: user\._id/);
});

test("Admin invitations reject applications that already have an owner", () => {
  assert.match(inviteApi, /application\.userId != null \|\| application\.advertiserUserId != null/);
  assert.match(inviteApi, /application_already_owned/);
  assert.match(inviteApi, /Activation invitations cannot be used to replace account ownership/);
});

test("Advertiser activation checks ownership and atomically claims unowned applications", () => {
  assert.match(activationApi, /application\.userId != null \|\| application\.advertiserUserId != null/);
  assert.match(activationApi, /userId: \{ \$in: \[null\] \}, advertiserUserId: \{ \$in: \[null\] \}/);
  assert.match(activationApi, /withTransaction/);
  assert.match(activationApi, /advertiserApplicationId: application\._id/);
  assert.match(activationApi, /Activation cannot replace account ownership/);
});

test("Admin review queue treats either ownership field as linked and disables activation", () => {
  assert.match(adminAdvertisingPage, /item\.advertiserUserId\|\|item\.userId\?"Account linked"/);
  assert.match(adminAdvertisingPage, /disabled=\{!!busy\|\|!!item\.advertiserUserId\|\|!!item\.userId\}/);
});


test("Campaign checkout, verification and webhook share R2 validation with bounded legacy compatibility", () => {
  assert.match(campaignPaymentInitialize, /isValidStoredCampaignCreative\(campaign\.creativeUrl, user\._id\.toString\(\)\)/);
  assert.match(campaignPaymentVerify, /isValidStoredCampaignCreative\(campaign\.creativeUrl, user\._id\.toString\(\)\)/);
  assert.match(campaignMedia, /candidate\.origin !== base\.origin/);
  assert.match(campaignMedia, /campaigns\/\$\{encodeURIComponent\(userId\)\}\//);
  assert.match(campaignMedia, /candidate\.protocol !== "https:"/);
  assert.match(campaignPaymentInitialize, /campaign\.status !== "approved"/);
  assert.match(campaignPaymentInitialize, /pricingApprovedAt/);
  assert.match(campaignPaymentVerify, /verifiedAmount !== expectedAmount/);
  assert.match(campaignPaymentVerify, /manual_review/);
  assert.match(campaignMedia, /export function isValidStoredCampaignCreative/);
  assert.match(campaignMedia, /data:image/);
  assert.match(paystackWebhook, /isValidStoredCampaignCreative\(campaign\.creativeUrl, String\(campaign\.advertiserUserId\)\)/);
});
