import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { canAccessSellerOnboarding, canStartSellerOnboarding } from "@/lib/role-permissions.mjs";
import { hashSellerPhoneToken, normalizeGhanaMobilePhone, type SellerPhoneVerificationChallenge } from "@/lib/seller-phone-verification";
import { hashSellerEmailToken, type SellerEmailVerificationChallenge } from "@/lib/seller-email-verification";
import { sendVendorRegistrationConfirmationEmail } from "@/lib/seller-confirmation-email";
import { encryptSellerPayoutDetails, getSellerPayoutEncryptionKey } from "@/lib/seller-payout-security";
import { isSupportedPaystackGhanaBank } from "@/lib/paystack-banks";
import { assertSellerStoreNameIndex, isSellerStoreNameDuplicateError, isSellerStoreNameTaken, normalizeStoreName } from "@/lib/seller-store-name";
import { createGhanaCardApplicantDetailsFingerprint } from "@/lib/seller-ghana-card-normalization";
export const dynamic = "force-dynamic";

type ReverseGeocodeResult = { address?: Record<string, unknown>; display_name?: string };
const GHANA_SELLER_REGIONS = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"] as const;

function normalizeRegionName(value: string) {
  return value.trim().toLocaleLowerCase("en").replace(/\s+region$/i, "").replace(/\s+/g, " ");
}

async function verifyShopGpsLocation(value: unknown): Promise<{ latitude: number; longitude: number; accuracy: number; region: string; placeName: string }> {
  if (!value || typeof value !== "object") throw new Error("SELLER_GPS_REQUIRED");
  const gps = value as Record<string, unknown>;
  const latitude = gps.latitude;
  const longitude = gps.longitude;
  const accuracy = gps.accuracy;
  const capturedAt = typeof gps.capturedAt === "string" ? new Date(gps.capturedAt) : null;
  if (typeof latitude !== "number" || typeof longitude !== "number" || typeof accuracy !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracy) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
      accuracy <= 0 || accuracy > 1000 || !capturedAt || Number.isNaN(capturedAt.getTime()) ||
      Math.abs(Date.now() - capturedAt.getTime()) > 10 * 60 * 1000) {
    throw new Error("SELLER_GPS_INVALID");
  }

  // Nominatim is a no-cost interim reverse-geocoding source. One lookup is
  // performed per application; failures fail closed rather than trusting the
  // applicant-selected region. Do not use this as anti-spoofing or identity proof.
  let response: Response;
  try {
    response = await fetch(
      "https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=10&lat=" +
        encodeURIComponent(String(latitude)) + "&lon=" + encodeURIComponent(String(longitude)),
      {
        headers: { "User-Agent": "KejetiaMarketSellerLocationVerification/1.0 (seller onboarding)" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      }
    );
  } catch {
    throw new Error("SELLER_GPS_LOOKUP_UNAVAILABLE");
  }
  if (!response.ok) throw new Error("SELLER_GPS_LOOKUP_UNAVAILABLE");
  let result: ReverseGeocodeResult;
  try { result = await response.json() as ReverseGeocodeResult; } catch { throw new Error("SELLER_GPS_LOOKUP_UNAVAILABLE"); }
  const address = result.address;
  if (!address || typeof address !== "object") throw new Error("SELLER_GPS_REGION_UNRESOLVED");
  if (typeof address.country_code !== "string" || address.country_code.toLowerCase() !== "gh") throw new Error("SELLER_GPS_OUTSIDE_ALLOWED_REGION");
  const possibleRegions = [address.state, address.region]
    .filter((item): item is string => typeof item === "string").map(normalizeRegionName);
  const region = GHANA_SELLER_REGIONS.find((allowed) => possibleRegions.includes(normalizeRegionName(allowed)));
  if (!region) throw new Error("SELLER_GPS_REGION_UNRESOLVED");
  return {
    latitude,
    longitude,
    accuracy,
    region,
    placeName: typeof result.display_name === "string" ? result.display_name.slice(0, 300) : "",
  };
}
export async function GET() {
 const user=await getCurrentUser();
 if(!user) return NextResponse.json({error:"Authentication required."},{status:401});
 if(!canAccessSellerOnboarding(user.role)) return NextResponse.json({error:"Vendor onboarding is available to buyer and vendor accounts only."},{status:403,headers:{"Cache-Control":"no-store"}});
 const db=await getDatabase();
 const profile=await db.collection("seller_profiles").findOne({userId:user._id},{projection:{status:1,legalFirstName:1,legalSurname:1,dateOfBirth:1,ghanaCardNumber:1,identityVerificationStatus:1,phone:1,phoneVerifiedAt:1,ghanaPostGpsAddress:1,shopLocation:1,dispatchLocation:1,townCity:1,storeName:1,description:1,country:1,region:1,businessCertificateNumber:1,businessType:1,ownershipType:1,companyName:1,referralSource:1,referralOther:1,whatsappPhone:1,whatsappSameAsPhone:1,businessDocumentKeys:1,ghanaCardFrontKey:1,ghanaCardBackKey:1,passportPhotoKey:1,updatedAt:1}});
 return NextResponse.json({
  status:user.sellerStatus||profile?.status||"not_applied",
  storeName:profile?.storeName||"",
  dispatchLocation:profile?.dispatchLocation||"",
  companyName:profile?.companyName||"",
  ownershipType:profile?.ownershipType||"individual",
  referralSource:profile?.referralSource||"",
  referralOther:profile?.referralOther||"",
  whatsappPhone:profile?.whatsappPhone||profile?.phone||user.phone||"",
  whatsappSameAsPhone:profile?.whatsappSameAsPhone !== false,
  phoneVerified:Boolean(profile?.phoneVerifiedAt),
  businessCertificateNumber:profile?.businessCertificateNumber||"",
  businessType:profile?.businessType||user.businessType||"",
  legalFirstName:profile?.legalFirstName||user.firstName||"",
  legalSurname:profile?.legalSurname||user.surname||"",
  dateOfBirth:profile?.dateOfBirth||"",
  ghanaCardNumber:profile?.ghanaCardNumber||"",
  identityVerificationStatus:profile?.identityVerificationStatus||"not_started",
  phone:profile?.phone||user.phone||"",
  ghanaPostGpsAddress:profile?.ghanaPostGpsAddress||"",
  shopLocation:profile?.shopLocation||"",
  townCity:profile?.townCity||"",
  description:profile?.description||"",
  country:profile?.country||"Ghana",
  region:profile?.region||"",
  businessDocumentCount:Array.isArray(profile?.businessDocumentKeys)?profile.businessDocumentKeys.length:0,
  identityDocuments:{
   ghanaCardFront:typeof profile?.ghanaCardFrontKey==="string"&&Boolean(profile.ghanaCardFrontKey),
   ghanaCardBack:typeof profile?.ghanaCardBackKey==="string"&&Boolean(profile.ghanaCardBackKey),
   passportPhoto:typeof profile?.passportPhotoKey==="string"&&Boolean(profile.passportPhotoKey)
  },
  role:user.role
 },{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canStartSellerOnboarding(user.role, user.sellerStatus)) return NextResponse.json({ error: "This account is not eligible to start vendor onboarding." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "approved") return NextResponse.json({ error: "Your vendor account is already approved. Use the Vendor Centre to manage your store; this action cannot restart or downgrade your approval." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "pending") return NextResponse.json({ error: "Your vendor registration has already been submitted and is awaiting review. You do not need to register again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "suspended") return NextResponse.json({ error: "Your vendor account is suspended. Contact support for review instead of submitting a new application." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const existingProfile = await db.collection("seller_profiles").findOne(
    { userId: user._id },
    { projection: { status: 1 } }
  );
  if (user.sellerStatus === "pending" || existingProfile?.status === "pending") {
    return NextResponse.json(
      { error: "Your vendor application is already under review. You cannot submit another application until the review is complete. Contact support if you need to correct your details." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (user.sellerStatus === "approved" || existingProfile?.status === "approved") {
    return NextResponse.json({ error: "Your vendor account is already approved. Use the Vendor Centre to manage your store." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  if (user.sellerStatus === "suspended" || existingProfile?.status === "suspended") {
    return NextResponse.json({ error: "Your vendor account is suspended. Contact support for review." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const payoutMethod = typeof body.payoutMethod === "string" ? body.payoutMethod.trim().toLowerCase() : "later";
  const payoutProvider = typeof body.payoutProvider === "string" ? body.payoutProvider.trim().slice(0, 60) : "";
  const payoutBankName = typeof body.payoutBankName === "string" ? body.payoutBankName.trim().slice(0, 100) : "";
  const payoutBankCode = typeof body.payoutBankCode === "string" ? body.payoutBankCode.trim().slice(0, 40) : "";
  const payoutAccountHolderName = typeof body.payoutAccountHolderName === "string" ? body.payoutAccountHolderName.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  const payoutAccountNumberInput = typeof body.payoutAccountNumber === "string" ? body.payoutAccountNumber.trim() : "";
  const legalFirstName = typeof body?.legalFirstName === "string" ? body.legalFirstName.trim().slice(0, 100) : "";
  const legalSurname = typeof body?.legalSurname === "string" ? body.legalSurname.trim().slice(0, 100) : "";
  const dateOfBirth = typeof body?.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
  const ghanaCardNumber = typeof body?.ghanaCardNumber === "string" ? body.ghanaCardNumber.trim().toUpperCase() : "";
  const verifyIdentityNow = body?.verifyIdentityNow === true || (!("verifyIdentityNow" in body) && Boolean(ghanaCardNumber));
  const submittedPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
  const phone = normalizeGhanaMobilePhone(submittedPhone) || "";
  if (!phone) {
    return NextResponse.json({ error: "Enter a valid Ghana mobile number in the exact format +233xxxxxxxxx." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const phoneVerificationChallengeId = typeof body?.phoneVerificationChallengeId === "string" ? body.phoneVerificationChallengeId.trim() : "";
  const phoneVerificationToken = typeof body?.phoneVerificationToken === "string" ? body.phoneVerificationToken.trim() : "";
  const emailVerificationChallengeId = typeof body?.emailVerificationChallengeId === "string" ? body.emailVerificationChallengeId.trim() : "";
  const emailVerificationToken = typeof body?.emailVerificationToken === "string" ? body.emailVerificationToken.trim() : "";
  const ageEligibilityConsent = body?.ageEligibilityConsent === true;
  const ghanaPostGpsAddress = typeof body?.ghanaPostGpsAddress === "string" ? body.ghanaPostGpsAddress.trim().toUpperCase().slice(0, 30) : "";
  const shopLocation = typeof body?.shopLocation === "string" ? body.shopLocation.trim().slice(0, 200) : "";
  const dispatchLocation = typeof body?.dispatchLocation === "string" ? body.dispatchLocation.trim().slice(0, 200) : "";
  const townCity = typeof body?.townCity === "string" ? body.townCity.trim().slice(0, 100) : "";
  const storeName = typeof body?.storeName === "string" ? body.storeName.trim().slice(0, 100) : "";
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 1000) : "";
  const country = typeof body?.country === "string" ? body.country.trim().slice(0, 80) : "";
  if (country !== "Ghana") {
    return NextResponse.json({ error: "Vendor registration is currently available in Ghana only." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const region = typeof body?.region === "string" ? body.region.trim().slice(0, 80) : "";
  let normalizedStoreName = "";
  try {
    await assertSellerStoreNameIndex(db);
    normalizedStoreName = normalizeStoreName(storeName);
    if (await isSellerStoreNameTaken(db, storeName, user._id)) {
      return NextResponse.json({ error: "This shop name is already taken. Please choose another name." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
  } catch (error) {
    if (error instanceof Error && error.message === "SELLER_STORE_NAME_INDEX_NOT_READY") {
      return NextResponse.json({ error: "Shop-name integrity setup is not complete yet. Vendor registration is temporarily unavailable; please try again later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Shop-name uniqueness could not be verified. Please try again later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const businessCertificateNumber = typeof body?.businessCertificateNumber === "string" ? body.businessCertificateNumber.trim().slice(0, 100) : "";
  const ownershipType = typeof body?.ownershipType === "string" ? body.ownershipType.trim().toLowerCase() : "";
  const companyName = typeof body?.companyName === "string" ? body.companyName.trim().slice(0, 150) : "";
  const referralSource = typeof body?.referralSource === "string" ? body.referralSource.trim().toLowerCase() : "";
  const referralOther = typeof body?.referralOther === "string" ? body.referralOther.trim().slice(0, 160) : "";
  const whatsappSameAsPhone = body?.whatsappSameAsPhone === true || body?.whatsappSameAsPhone === "true";
  const submittedWhatsappPhone = typeof body?.whatsappPhone === "string" ? body.whatsappPhone.trim() : "";
  const whatsappPhone = whatsappSameAsPhone ? phone : (normalizeGhanaMobilePhone(submittedWhatsappPhone) || "");
  const legalConsent = body?.legalConsent === true;
  const legalVersion = typeof body?.legalVersion === "string" ? body.legalVersion.trim() : "";
  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
  const allowedOwnershipTypes = ["individual", "company"];
  const allowedReferralSources = ["facebook", "tiktok", "instagram", "google", "friend", "whatsapp", "advertisement", "radio", "television", "influencer", "event", "other"];
  const allowedGhanaRegions = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];
  const businessType = typeof body?.businessType === "string" ? body.businessType.trim().toLowerCase() : "";
  const consent = body?.consent === true;
  if (!["later", "bank", "mobile_money"].includes(payoutMethod)) {
    return NextResponse.json({ error: "Choose a valid vendor payout method." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (payoutMethod !== "later") {
    if (payoutAccountHolderName.length < 2 || /[<>\u0000-\u001f]/.test(payoutAccountHolderName)) return NextResponse.json({ error: "Enter a valid payout account holder name." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    if (!getSellerPayoutEncryptionKey()) return NextResponse.json({ error: "Payout account security is not configured. Choose to set this up later or contact support." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    if (payoutMethod === "bank") {
      if (!payoutBankName || !payoutBankCode || !/^[a-zA-Z0-9][a-zA-Z0-9 -]{3,33}$/.test(payoutAccountNumberInput.replace(/\s/g, ""))) return NextResponse.json({ error: "Choose a supported bank and enter a valid bank account number." }, { status: 400, headers: { "Cache-Control": "no-store" } });
      try {
        if (!(await isSupportedPaystackGhanaBank(payoutBankName, payoutBankCode))) return NextResponse.json({ error: "Choose a bank from Paystack's current supported Ghana bank list." }, { status: 400, headers: { "Cache-Control": "no-store" } });
      } catch {
        return NextResponse.json({ error: "Paystack's live bank directory is unavailable. Choose another payout method or try again later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    } else if (!["MTN Mobile Money", "Telecel Cash", "AT Money"].includes(payoutProvider) || !normalizeGhanaMobilePhone(payoutAccountNumberInput)) {
      return NextResponse.json({ error: "Choose a supported mobile-money network and enter a valid Ghana mobile number." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
  }
  let verifiedShopGps: Awaited<ReturnType<typeof verifyShopGpsLocation>> | null = null;
  const rawShopGps = body.shopGps;
  const gpsIsAbsent =
    rawShopGps === undefined ||
    rawShopGps === null ||
    rawShopGps === "" ||
    (typeof rawShopGps === "string" && rawShopGps.trim().toLowerCase() === "null");
  if (!gpsIsAbsent) {
    try {
      verifiedShopGps = await verifyShopGpsLocation(body.shopGps);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "SELLER_GPS_REQUIRED" || code === "SELLER_GPS_INVALID") {
        return NextResponse.json({ error: "The optional GPS reading is invalid. Recapture it or continue without GPS." }, { status: 400, headers: { "Cache-Control": "no-store" } });
      }
      if (code === "SELLER_GPS_OUTSIDE_ALLOWED_REGION") {
        return NextResponse.json({ error: "GPS verification indicates that the shop is outside Ghana. Choose a shop location in Ghana or continue without optional GPS." }, { status: 403, headers: { "Cache-Control": "no-store" } });
      }
      if (code === "SELLER_GPS_REGION_UNRESOLVED") {
        return NextResponse.json({ error: "We could not reliably identify the GPS region. Check your device location and try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      return NextResponse.json({ error: "The location verification service is temporarily unavailable. Your application was not submitted; please try again later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  const normalizedRegion = normalizeRegionName(region);
  const normalizedTownCity = townCity.trim();
  const isAllowedSellerRegion = GHANA_SELLER_REGIONS.some((allowed) => normalizeRegionName(allowed) === normalizedRegion);
  if (!normalizedTownCity || !isAllowedSellerRegion) {
    return NextResponse.json({ error: "Enter a town or city and one of Ghana’s 16 regions for your shop location." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (verifiedShopGps && normalizeRegionName(region) !== normalizeRegionName(verifiedShopGps.region)) {
    return NextResponse.json({ error: "The selected shop region does not match the optional GPS reading. Correct the region or recapture GPS at the physical shop." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if (!legalFirstName || !legalSurname || !dateOfBirth || !phone || !shopLocation || !storeName || !country || !townCity || !isAllowedSellerRegion || !allowedGhanaRegions.some((allowed) => allowed.toLocaleLowerCase("en") === normalizedRegion) || !allowedBusinessTypes.includes(businessType) || !allowedOwnershipTypes.includes(ownershipType)) {
    return NextResponse.json({ error: "Complete all required identity, contact and store fields. Seller shops may be located anywhere in Ghana." }, { status: 400 });
  }
  if (referralSource && !allowedReferralSources.includes(referralSource)) {
    return NextResponse.json({ error: "Choose where you heard about Kejetia Online Mall." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (referralSource === "other" && !referralOther) {
    return NextResponse.json({ error: "Please specify where you heard about Kejetia Online Mall." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (referralSource !== "other" && referralOther) {
    return NextResponse.json({ error: "Only provide an explanation when you select Other." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (!whatsappSameAsPhone && submittedWhatsappPhone && !whatsappPhone) {
    return NextResponse.json({ error: "Enter a valid WhatsApp number or leave it blank to offer phone contact only." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (ownershipType === "company" && !companyName) {
    return NextResponse.json({ error: "Company accounts require the registered company name. The business certificate number is optional." }, { status: 400 });
  }
  if (!legalConsent || legalVersion !== "2026-11-07") {
    return NextResponse.json({ error: "Review and accept the current vendor agreements before submitting the application." }, { status: 400 });
  }
  if (!ageEligibilityConsent) {
    return NextResponse.json({ error: "Only applicants aged 21 or older are eligible. Confirm your age eligibility before submitting." }, { status: 400 });
  }
  if (verifyIdentityNow && !/^GHA-[0-9]{9}-[0-9]$/.test(ghanaCardNumber)) {
    return NextResponse.json({ error: "Enter a valid Ghana Card number to request identity verification, or choose to verify later." }, { status: 400 });
  }
  const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== dateOfBirth) {
    return NextResponse.json({ error: "Enter a valid date of birth." }, { status: 400 });
  }
  const account = await db.collection("users").findOne({ _id: user._id }, { projection: { dateOfBirth: 1, email: 1, phone: 1 } });
  if (!account) return NextResponse.json({ error: "Your account could not be found. Sign in again and retry." }, { status: 401 });
  if (account.dateOfBirth && account.dateOfBirth !== dateOfBirth) {
    return NextResponse.json({ error: "Use the date of birth already recorded on your account. Contact support if it needs correction." }, { status: 400 });
  }
  if (!user.email || (account.email && String(account.email).toLowerCase() !== user.email.toLowerCase())) {
    return NextResponse.json({ error: "Vendor applications require a valid email address on your account." }, { status: 400 });
  }
  let phoneTokenHash: string;
  let emailTokenHash: string;
  try {
    phoneTokenHash = hashSellerPhoneToken(phoneVerificationToken);
    emailTokenHash = hashSellerEmailToken(emailVerificationToken);
  } catch {
    return NextResponse.json({ error: "Email or mobile verification is not configured securely. Please contact support." }, { status: 503 });
  }
  const verifiedEmailChallenge = await db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").findOne({
    _id: emailVerificationChallengeId,
    userId: user._id,
    email: user.email.toLowerCase(),
    verifiedAt: { $type: "date" },
    verificationTokenHash: emailTokenHash,
    expiresAt: { $gt: new Date() }
  });
  if (!verifiedEmailChallenge) {
    return NextResponse.json({ error: "Your email verification has expired or does not match this account. Verify your email again." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const verifiedPhoneChallenge = await db.collection<SellerPhoneVerificationChallenge>("seller_phone_verification_challenges").findOne({
    _id: phoneVerificationChallengeId,
    userId: user._id,
    phone,
    email: user.email.toLowerCase(),
    verifiedAt: { $type: "date" },
    verificationTokenHash: phoneTokenHash,
    expiresAt: { $gt: new Date() }
  });
  if (!verifiedPhoneChallenge) {
    return NextResponse.json({ error: "Your mobile verification has expired or does not match this account. Verify your phone again." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const nowUtc = new Date();
  const todayUtc = new Date(Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate()));
  if (birthDate >= todayUtc) return NextResponse.json({ error: "Date of birth must be in the past." }, { status: 400 });
  let age = todayUtc.getUTCFullYear() - birthDate.getUTCFullYear();
  if (todayUtc.getUTCMonth() < birthDate.getUTCMonth() || (todayUtc.getUTCMonth() === birthDate.getUTCMonth() && todayUtc.getUTCDate() < birthDate.getUTCDate())) age--;
  if (age < 21) return NextResponse.json({ error: "Vendor registration is available only to applicants aged 21 or older." }, { status: 403 });
  if (verifyIdentityNow && !consent) return NextResponse.json({ error: "Consent to Ghana Card text verification is required when you choose to verify now." }, { status: 400 });
  if (!canStartSellerOnboarding(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "This account is not eligible to start vendor onboarding." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const uploadedIdentity = await db.collection("seller_profiles").findOne(
    { userId: user._id },
    { projection: { ghanaCardFrontKey: 1, ghanaCardBackKey: 1, passportPhotoKey: 1, businessDocumentKeys: 1, ghanaCardAiVerification: 1 } }
  );
  const expectedCardFingerprint = createGhanaCardApplicantDetailsFingerprint(user._id.toString(), legalFirstName, legalSurname, dateOfBirth);
  if (verifyIdentityNow) {
    if (!uploadedIdentity || !uploadedIdentity.ghanaCardFrontKey || !uploadedIdentity.ghanaCardBackKey || !uploadedIdentity.passportPhotoKey) {
      return NextResponse.json({ error: "Upload the front and back of your Ghana Card and your passport-size photo, or choose to verify later." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const aiCardCheck = uploadedIdentity.ghanaCardAiVerification as {
      nameMatch?: boolean;
      dateOfBirthMatch?: boolean;
      verifiedAt?: Date;
      cardFrontKey?: string;
      applicantDetailsFingerprint?: string;
    } | undefined;
    if (aiCardCheck?.nameMatch !== true ||
        aiCardCheck?.dateOfBirthMatch !== true ||
        !(aiCardCheck.verifiedAt instanceof Date) ||
        aiCardCheck.cardFrontKey !== uploadedIdentity.ghanaCardFrontKey ||
        aiCardCheck.applicantDetailsFingerprint !== expectedCardFingerprint) {
      return NextResponse.json({ error: "Re-upload the front of your Ghana Card and verify it against your current legal name and date of birth, or choose to verify later." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
  }
  const businessDocumentKeys = uploadedIdentity?.businessDocumentKeys;
  if (ownershipType === "company" && (!Array.isArray(businessDocumentKeys) || businessDocumentKeys.length === 0)) {
    return NextResponse.json({ error: "Upload the registered company’s business document before submitting." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const payoutAccountNumber = payoutMethod === "mobile_money"
    ? (normalizeGhanaMobilePhone(payoutAccountNumberInput) || payoutAccountNumberInput.replace(/[\s()-]/g, ""))
    : payoutAccountNumberInput.replace(/\s/g, "");
  const payoutToSave = payoutMethod === "later" ? null : {
    userId: user._id,
    method: payoutMethod,
    provider: payoutMethod === "bank" ? "Bank transfer" : payoutProvider,
    ...(payoutMethod === "bank" ? { bankCode: payoutBankCode } : { bankCode: "" }),
    accountNumberLast4: payoutAccountNumber.slice(-4),
    encryptedDetails: encryptSellerPayoutDetails({
      accountHolderName: payoutAccountHolderName,
      accountNumber: payoutAccountNumber,
      ...(payoutMethod === "bank" ? { bankName: payoutBankName } : {})
    }, user._id.toString()),
    status: "pending_verification",
    updatedAt: new Date()
  };
  if (payoutToSave) await db.collection("seller_payout_accounts").createIndex({ userId: 1 }, { unique: true, name: "uniq_seller_payout_account_user" });
  const client = await getMongoClient();
  const session = client.startSession();
  const submittedAt = new Date();
  try {
    await session.withTransaction(async () => {
      const phoneChallenge = await db.collection<SellerPhoneVerificationChallenge>("seller_phone_verification_challenges").deleteOne({
        _id: phoneVerificationChallengeId,
        userId: user._id,
        phone,
        email: user.email!.toLowerCase(),
        verifiedAt: { $type: "date" },
        verificationTokenHash: phoneTokenHash,
        expiresAt: { $gt: submittedAt }
      }, { session });
      if (phoneChallenge.deletedCount !== 1) throw new Error("SELLER_PHONE_VERIFICATION_CONFLICT");

      const emailChallenge = await db.collection<SellerEmailVerificationChallenge>("seller_email_verification_challenges").deleteOne({
        _id: emailVerificationChallengeId,
        userId: user._id,
        email: user.email!.toLowerCase(),
        verifiedAt: { $type: "date" },
        verificationTokenHash: emailTokenHash,
        expiresAt: { $gt: submittedAt }
      }, { session });
      if (emailChallenge.deletedCount !== 1) throw new Error("SELLER_EMAIL_VERIFICATION_CONFLICT");

      const currentUser = await db.collection("users").findOne(
        { _id: user._id, role: { $in: ["buyer", "seller"] }, sellerStatus: { $nin: ["pending", "approved", "suspended"] } },
        { session, projection: { _id: 1 } }
      );
      if (!currentUser) throw new Error("SELLER_APPLICATION_ACCOUNT_CONFLICT");

      const currentProfile = await db.collection("seller_profiles").findOne(
        { userId: user._id },
        { session, projection: { status: 1, ghanaCardNumber: 1, identityVerificationStatus: 1, ghanaCardFrontKey: 1, ghanaCardAiVerification: 1 } }
      );
      if (["pending", "approved", "suspended"].includes(String(currentProfile?.status || ""))) {
        throw new Error("SELLER_APPLICATION_PROFILE_CONFLICT");
      }
      if (verifyIdentityNow) {
        const currentAiCheck = currentProfile?.ghanaCardAiVerification as {
          nameMatch?: boolean;
          dateOfBirthMatch?: boolean;
          verifiedAt?: Date;
          cardFrontKey?: string;
          applicantDetailsFingerprint?: string;
        } | undefined;
        if (!currentProfile?.ghanaCardFrontKey ||
            currentAiCheck?.nameMatch !== true ||
            currentAiCheck?.dateOfBirthMatch !== true ||
            !(currentAiCheck.verifiedAt instanceof Date) ||
            currentAiCheck.cardFrontKey !== currentProfile.ghanaCardFrontKey ||
            currentAiCheck.applicantDetailsFingerprint !== expectedCardFingerprint) {
          throw new Error("SELLER_APPLICATION_IDENTITY_CONFLICT");
        }
      }

      const profileUpdate = await db.collection("seller_profiles").updateOne(
        { userId: user._id },
        {
          $set: {
            userId: user._id,
            legalFirstName,
            legalSurname,
            dateOfBirth,
            ...(verifyIdentityNow ? { ghanaCardNumber, identityVerificationStatus: "pending_review" } : {}),
            phone,
            ghanaPostGpsAddress,
            townCity,
            ...(verifiedShopGps ? { shopGps: { latitude: verifiedShopGps.latitude, longitude: verifiedShopGps.longitude, accuracy: verifiedShopGps.accuracy, placeName: verifiedShopGps.placeName, verifiedRegion: verifiedShopGps.region, verifiedAt: submittedAt } } : {}),
            shopLocation,
            dispatchLocation,
            businessCertificateNumber,
            storeName,
            storeNameNormalized: normalizedStoreName,
            description,
            country,
            region,
            businessType,
            ownershipType,
            companyName,
            referralSource,
            referralOther: referralSource === "other" ? referralOther : "",
            whatsappPhone,
            whatsappSameAsPhone,
            phoneVerifiedAt: submittedAt,
            consentGivenAt: submittedAt,
            ageEligibilityConfirmedAt: submittedAt,
            submittedAt,
            status: "pending",
            updatedAt: submittedAt
          },
          $setOnInsert: { createdAt: submittedAt },
          $unset: { reviewedAt: "", reviewedBy: "", decisionReason: "" }
        },
        { upsert: true, session }
      );
      if (profileUpdate.matchedCount !== 1 && profileUpdate.upsertedCount !== 1) {
        throw new Error("SELLER_APPLICATION_PROFILE_CONFLICT");
      }

      if (payoutToSave) {
        await db.collection("seller_payout_accounts").updateOne(
          { userId: user._id },
          { $set: { ...payoutToSave, updatedAt: submittedAt }, $setOnInsert: { createdAt: submittedAt } },
          { upsert: true, session }
        );
        await db.collection("seller_payout_account_events").insertOne({
          action: "seller_payout_account_saved_during_registration", userId: user._id, actorId: user._id,
          method: payoutToSave.method, provider: payoutToSave.provider,
          ...(payoutMethod === "bank" ? { bankCode: payoutBankCode } : {}),
          accountNumberLast4: payoutToSave.accountNumberLast4, status: "pending_verification", createdAt: submittedAt
        }, { session });
      }

      const userUpdate = await db.collection("users").updateOne(
        { _id: user._id, role: { $in: ["buyer", "seller"] }, sellerStatus: { $nin: ["pending", "approved", "suspended"] } },
        { $set: {
          role: "seller",
          sellerStatus: "pending",
          phone,
          phoneVerifiedAt: submittedAt,
          businessType,
          ownershipType,
          ...(companyName ? { companyName } : {}),
          ...(account.dateOfBirth ? {} : { dateOfBirth }),
          verified: true,
          emailVerifiedAt: submittedAt,
          emailVerificationRequired: false,
          legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: submittedAt, accountType: "seller", ageEligibilityMinimum: 21, ageEligibilityConfirmed: true },
          updatedAt: submittedAt
        } },
        { session }
      );
      if (userUpdate.modifiedCount !== 1) throw new Error("SELLER_APPLICATION_ACCOUNT_CONFLICT");
    });

    try {
      if (user.email) await sendVendorRegistrationConfirmationEmail(user.email, user.firstName || "", storeName);
    } catch {
      // Keep the submitted application if the notification provider is temporarily unavailable.
      console.error("Seller confirmation email delivery failed.");
    }
    return NextResponse.json({ ok: true, status: "pending", message: "Your shop profile has been created and submitted for seller review." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isSellerStoreNameDuplicateError(error)) {
      return NextResponse.json({ error: "This shop name is already taken. Please choose another name." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === 11000) {
      return NextResponse.json({ error: "This application conflicts with an existing record. Refresh the page and try again, or contact support." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof Error && error.message === "SELLER_APPLICATION_ACCOUNT_CONFLICT") {
      return NextResponse.json({ error: "Your account changed while the application was being submitted. Refresh the page and check your seller status." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof Error && error.message === "SELLER_APPLICATION_PROFILE_CONFLICT") {
      return NextResponse.json({ error: "A vendor application already exists or changed while you were submitting. Refresh the page and check its status." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof Error && error.message === "SELLER_APPLICATION_IDENTITY_CONFLICT") {
      return NextResponse.json({ error: "Your Ghana Card or applicant details changed while you were submitting. Re-upload the card front, verify your current details, and submit again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof Error && error.message === "SELLER_PHONE_VERIFICATION_CONFLICT") {
      return NextResponse.json({ error: "Your mobile verification was already used or expired. Verify your mobile number again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof Error && error.message === "SELLER_EMAIL_VERIFICATION_CONFLICT") {
      return NextResponse.json({ error: "Your email verification was already used or expired. Verify your email address again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Seller application submission failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Could not safely save your vendor application. Please try again." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }
}
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canAccessSellerOnboarding(user.role)) return NextResponse.json({ error: "Vendor onboarding is available to buyer and vendor accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  if (!body || typeof body.businessCertificateNumber !== "string") {
    return NextResponse.json({ error: "Enter a valid business registration certificate number, or leave it blank." }, { status: 400 });
  }
  const businessCertificateNumber = body.businessCertificateNumber.trim().slice(0, 100);
  const db = await getDatabase();
  const result = await db.collection("seller_profiles").updateOne(
    { userId: user._id },
    { $set: { businessCertificateNumber, certificateVerificationStatus: businessCertificateNumber ? "pending" : "not_provided", updatedAt: new Date() } }
  );
  if (!result.matchedCount) {
    return NextResponse.json({ error: "Submit your vendor application first before updating the certificate." }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    certificateVerificationStatus: businessCertificateNumber ? "pending" : "not_provided",
    message: businessCertificateNumber
      ? "Business certificate saved. Your request for free verification is pending review."
      : "Business certificate cleared. This field is optional and your existing vendor application remains unchanged."
  });
}
