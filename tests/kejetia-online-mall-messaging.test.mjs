import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const brevo = read("../src/lib/brevo-email.ts");
const sms = read("../src/lib/seller-phone-verification.ts");
const vendorEmailOtp = read("../src/app/api/seller/email-verification/request/route.ts");
const resendOtp = read("../src/app/api/auth/resend-verification/route.ts");
const businessOtp = read("../src/app/api/advertiser/signup/route.ts");
const recoveryOtp = read("../src/app/api/auth/forgot-password/route.ts");
const welcome = read("../src/lib/account-welcome-email.ts");
const vendorWelcome = read("../src/lib/seller-confirmation-email.ts");
const verificationRoute = read("../src/app/api/auth/verify-email/route.ts");

test("transactional email sender always uses Kejetia Online Mall branding", () => {
  assert.match(brevo, /const senderName = "Kejetia Online Mall"/);
  assert.match(brevo, /no-reply@kejetiaonlinemall\.com/);
});

test("vendor, customer, business and recovery OTPs are contextual, time-limited and warn against sharing", () => {
  assert.match(vendorEmailOtp, /accountLabel/);
  assert.match(vendorEmailOtp, /never share this OTP with anyone, including our staff/i);
  assert.match(resendOtp, /business account/);
  assert.match(resendOtp, /vendor account/);
  assert.match(resendOtp, /customer account/);
  assert.match(businessOtp, /business account verification code/);
  assert.match(recoveryOtp, /password recovery code/);
  assert.match(recoveryOtp, /never share this OTP with anyone, including our staff/i);
  assert.match(sms, /Kejetia Online Mall/);
  assert.match(sms, /never share this OTP with anyone, including our staff/i);
  assert.match(sms, /expires in 10 minutes/);
});

test("account welcome emails are personalized and distinguish account type and next steps", () => {
  assert.match(welcome, /firstName/);
  assert.match(welcome, /customer/);
  assert.match(welcome, /vendor/);
  assert.match(welcome, /business/);
  assert.match(welcome, /Next step/);
  assert.match(welcome, /strong, unique password/);
  assert.match(welcome, /install it from your browser/);
  assert.match(vendorWelcome, /Your vendor account has been created successfully/);
  assert.match(vendorWelcome, /Account status: Approved/);
  assert.match(verificationRoute, /sendAccountWelcomeEmail/);
});


test("public branding and storefront language consistently use Kejetia Online Mall and vendors", () => {
  const layout = read("../src/app/layout.tsx");
  const home = read("../src/app/HomePageClient.tsx");
  const manifest = read("../public/manifest.webmanifest");
  const llms = read("../src/app/llms.txt/route.ts");
  const guide = read("../src/app/seller-guide/page.tsx");
  const vendorPolicies = read("../src/app/seller-policies/page.tsx");
  const onboarding = read("../src/app/seller/onboarding/page.tsx");
  const help = read("../src/app/help/page.tsx");
  const settings = read("../src/app/settings/page.tsx");
  const policyIndex = read("../src/app/policies/page.tsx");
  const legal = read("../src/app/legal/LegalPageClient.tsx");
  const officialVendorGuide = read("../src/app/legal/seller-guide/SellerGuideClient.tsx");
  const advertise = read("../src/app/advertise/AdvertiseClient.tsx");
  const account = read("../src/app/account/page.tsx");
  const orders = read("../src/app/orders/page.tsx");
  assert.ok(layout.includes('default: "Buy, Sell & Find Jobs in Ghana | Kejetia Online Mall"'));
  assert.match(layout, /applicationName: "Kejetia Online Mall"/);
  assert.match(manifest, /"name": "Kejetia Online Mall"/);
  assert.match(manifest, /"theme_color": "#F36F21"/);
  assert.match(home, /Shop from vendors across Ghana/);
  assert.match(home, /Vendor and product transparency/);
  assert.match(home, /Product description has not been provided by the vendor yet/);
  assert.match(home, /Vendor Account/);
  assert.match(llms, /# Kejetia Online Mall/);
  assert.doesNotMatch(home, /Discover great finds at Kejetia Market/);
  assert.match(home + "\n" + read("../src/components/MarketplaceFooter.tsx"), /footer-brand-market">ONLINE<\/span><span className="footer-brand-tagline">MALL/);
  assert.match(guide, /<h1>Vendor Guide<\/h1>/);
  assert.match(guide, /VENDOR CENTRE/);
  assert.doesNotMatch(guide, /<h1>Seller Guide<\/h1>|SELLER CENTRE|seller account|Kejetia Market Online Shopping Mall/i);
  assert.match(vendorPolicies, /<h1>Vendor Policies<\/h1>/);
  assert.match(vendorPolicies, /VENDOR CENTRE/);
  assert.doesNotMatch(vendorPolicies, /<h1>Seller Policies<\/h1>|SELLER CENTRE|apply to sellers|Kejetia Market Online Shopping Mall|seller proceeds|seller payouts/i);
  assert.match(onboarding, /START SELLING/);
  assert.match(onboarding, /Sell with your Kejetia account/);
  assert.match(onboarding, /Set up a shop \(optional\)/);
  assert.match(onboarding, /Post without a shop/);
  assert.doesNotMatch(onboarding, /SELL ON KEJETIA MARKET|eligible to register as sellers|Seller mobile number|existing Google sign-in|eligible seller earnings|A seller document could not|seller proceeds|seller account|Seller guide|Seller policies|Seller policies and guidelines/i);
  assert.doesNotMatch(help, /KEJETIA MARKET CUSTOMER CARE|connect with sellers|Sellers should keep|seller onboarding|Seller centre|Seller policies|seller&apos;s private information/i);
  assert.doesNotMatch(settings, /Kejetia Market Online Shopping Mall|Seller and shop updates|shop and seller activity|public seller\/shop profile/i);
  // The legal index may present vendor guidance as separate resources or as one
  // consolidated Vendor Terms & Listing Standards document.
  assert.match(policyIndex, /Vendor Policies|Vendor Terms & Listing Standards/);
  assert.match(policyIndex, /Official Vendor Guide and Safety Standards|Vendor Terms & Listing Standards/);
  assert.doesNotMatch(policyIndex, /Seller Policies|Official Seller Guide|Kejetia Market Online Shopping Mall/i);
  assert.match(legal, /Vendor Agreement/);
  assert.doesNotMatch(legal, /connect with sellers|Sellers are responsible|seller identity|<p>vendors\b|<h2>\d+\. vendor\b/);
  assert.match(officialVendorGuide, /<h1>Official Vendor Guide/);
  assert.doesNotMatch(officialVendorGuide, /Seller Guide|\bsellers\s+must\b|Kejetia Market|<p>vendors\b|<h2>\d+\. vendor\b/);
  assert.doesNotMatch(advertise, /buyer and seller accounts only/i);
  assert.doesNotMatch(account, /seller identity image/i);
  assert.doesNotMatch(orders, /Seller rating saved|seller preparation|Updates from sellers|Seller payout eligibility|Kejetia Market can review|Seller or delivery issue|Rate the seller|Kejetia Market Online Shopping Mall/i);
});


test("shared navigation, registration completion and authenticator labels use current branding", () => {
  const sharedHeader = read("../src/components/KejetiaBrandHeader.tsx");
  const accountMfa = read("../src/lib/account-mfa.ts");
  const superAdminMfa = read("../src/lib/super-admin-mfa.ts");
  const registrationComplete = read("../src/app/seller/registration-complete/page.tsx");
  const workspace = read("../src/app/workspace/page.tsx");
  const accessibility = read("../src/app/settings/display-accessibility/page.tsx");
  const payoutRoute = read("../src/app/api/seller/payout-account/route.ts");
  const superAdminMfaSetup = read("../src/app/super-admin/mfa/setup/page.tsx");
  const serviceWorker = read("../public/sw.js");

  assert.match(sharedHeader, /className="kejetia-official-logo"/);
  assert.match(sharedHeader, /src="\/kejetia-market-logo-1140\.webp"/);
  assert.match(sharedHeader, /alt="KEJETIA MARKET ONLINE SHOPPING MALL"/);
  assert.match(sharedHeader, /aria-label="Kejetia Market branding"/);
  assert.doesNotMatch(sharedHeader, /kejetia-original-brand-card/);
  assert.ok(sharedHeader.includes('src="/kejetia-market-logo-1140.webp"'));
  assert.ok(sharedHeader.includes('alt="KEJETIA MARKET ONLINE SHOPPING MALL"'));
  assert.ok(sharedHeader.includes('className="kejetia-official-logo"'));
  assert.ok(sharedHeader.includes('src="/kejetia-market-logo-1140.webp"'));
  assert.ok(sharedHeader.includes('alt="KEJETIA MARKET ONLINE SHOPPING MALL"'));
  // The approved horizontal logo already contains the tagline; avoid requiring the retired text-only lockup.
  assert.doesNotMatch(sharedHeader, /kejetia-global-tagline/);
  assert.match(sharedHeader, /aria-label="Kejetia Market Online Shopping Mall home"/);
  assert.match(accountMfa, /encodeURIComponent\("Kejetia Online Mall"\)/);
  assert.match(superAdminMfa, /encodeURIComponent\("Kejetia Online Mall"\)/);
  assert.doesNotMatch(accountMfa, /encodeURIComponent\("Kejetia Market/);
  assert.doesNotMatch(superAdminMfa, /encodeURIComponent\("Kejetia Market/);
  assert.match(registrationComplete, /Vendor Centre/);
  assert.doesNotMatch(registrationComplete, /seller registration has been received/);
  assert.match(workspace, /Kejetia Online Mall · Workspace/);
  assert.doesNotMatch(workspace, /Kejetia Market Online Shopping Mall · Workspace/);
  assert.match(accessibility, /supported Kejetia Online Mall screens/);
  assert.match(payoutRoute, /Contact Kejetia Online Mall support/);
  assert.match(superAdminMfaSetup, /Add Kejetia Online Mall to an authenticator app/);
  assert.match(serviceWorker, /showNotification\("Kejetia Online Mall"/);
  assert.match(serviceWorker, /body: "You have an update\. Open the app to view it\."/);
  assert.doesNotMatch(serviceWorker, /data\.(?:title|body)/);
});


test("workspace presents one member account and shared selling tools", () => {
  const vendorWorkspace = read("../src/app/seller/page.tsx");
  const vendorPayouts = read("../src/app/seller/payouts/page.tsx");
  const vendorAnalytics = read("../src/app/seller/analytics/page.tsx");
  const workspace = read("../src/app/workspace/page.tsx");
  const onboardingApi = read("../src/app/api/seller/onboard/route.ts");
  const adminApplicationApi = read("../src/app/api/super-admin/seller-applications/route.ts");
  const help = read("../src/app/help/page.tsx");
  const returnsPolicy = read("../src/app/legal/returns/page.tsx");

  assert.match(vendorWorkspace, /VENDOR CENTRE/);
  assert.match(vendorWorkspace, /Start selling on Kejetia/);
  assert.match(vendorWorkspace, /Use your existing account/);
  assert.match(vendorWorkspace, /Post without a shop/);
  assert.match(vendorWorkspace, /Set up a shop \(optional\)/);
  assert.match(vendorWorkspace, /Selling is unavailable for this account/);
  assert.doesNotMatch(vendorWorkspace, /Kejetia Market Online Shopping Mall/);
  assert.match(vendorPayouts, /Vendor Centre/);
  assert.match(vendorPayouts, /VENDOR CENTRE \/ DIRECT SALES/);
  assert.match(vendorPayouts, /Customers pay you directly/);
  assert.match(vendorPayouts, /Kejetia does not collect or distribute payment for direct marketplace sales/);
  assert.doesNotMatch(vendorPayouts, /Eligible for settlement review|Held pending delivery \/ review|Previously settled|Your vendor balance/);
  assert.match(vendorPayouts, /Open marketplace/);
  assert.match(vendorWorkspace, /Past order payouts/);
  assert.doesNotMatch(vendorWorkspace, /Earnings &amp; payouts/);
  assert.match(vendorAnalytics, /VENDOR CENTRE \/ PERFORMANCE/);
  assert.match(vendorAnalytics, /Vendor account/);
  assert.match(workspace, /Member account/);
  assert.match(workspace, /Tools to post listings and promote your offers/);
  assert.match(workspace, /Listing guide/);
  assert.match(workspace, /Marketplace listing policies/);
  assert.doesNotMatch(workspace, /approved vendor shop|vendor status lookup|Vendor approval/);
  assert.match(onboardingApi, /Your vendor account is already approved\. Use the Vendor Centre/);
  assert.match(onboardingApi, /Vendor registration is currently available in Ghana only/);
  assert.match(adminApplicationApi, /A valid vendor application ID is required/);
  assert.match(adminApplicationApi, /Vendor approval is limited to applicants aged 21 or older/);
  assert.match(help, /KEJETIA ONLINE MALL · Effective \d{1,2} [A-Z][a-z]+ \d{4}/);
  assert.match(returnsPolicy, /Kejetia Online Mall is an open marketplace that helps buyers discover products and contact independent vendors/);
  assert.match(returnsPolicy, /buyer and vendor negotiate and complete the sale directly/);
  assert.match(returnsPolicy, /Buyer and vendor responsibilities/);
  assert.match(returnsPolicy, /Vendor policies/);
});


test("MFA recovery and footer branding use Kejetia Online Mall", () => {
  const accountMfaSettings = read("../src/app/settings/mfa/page.tsx");
  const footerLogo = read("../public/kejetia-footer-logo.svg");

  assert.match(accountMfaSettings, /not stored in readable form by Kejetia Online Mall/);
  assert.doesNotMatch(accountMfaSettings, /not stored in readable form by Kejetia Market/);
  assert.match(footerLogo, /aria-label="Kejetia Online Mall"/);
  assert.doesNotMatch(footerLogo, /aria-label="Kejetia Market/);
});


test("advertiser consent links resolve to legal sections and use current Kejetia branding", () => {
  const advertiserLegal = read("../src/app/advertiser-legal/page.tsx");
  const advertiserSignup = read("../src/app/advertiser/signup/page.tsx");
  for (const anchor of ["terms", "privacy", "agreement", "advertising", "refunds", "security", "delivery", "cookies", "complaints"]) {
    assert.match(advertiserSignup, new RegExp(`/advertiser-legal#${anchor}\\b`));
    assert.match(advertiserLegal, new RegExp(`id=["']${anchor}["']`));
  }
  assert.doesNotMatch(advertiserLegal, /Kejetia Market Online Shopping Mall/);
});
