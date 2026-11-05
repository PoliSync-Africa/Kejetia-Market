import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { canAccessSellerOnboarding, canStartSellerOnboarding } from "@/lib/role-permissions.mjs";
export const dynamic = "force-dynamic";
export async function GET() {
 const user=await getCurrentUser();
 if(!user) return NextResponse.json({error:"Authentication required."},{status:401});
 if(!canAccessSellerOnboarding(user.role)) return NextResponse.json({error:"Seller onboarding is available to buyer and seller accounts only."},{status:403,headers:{"Cache-Control":"no-store"}});
 const db=await getDatabase();
 const profile=await db.collection("seller_profiles").findOne({userId:user._id},{projection:{status:1,legalFirstName:1,legalSurname:1,dateOfBirth:1,ghanaCardNumber:1,phone:1,ghanaPostGpsAddress:1,shopLocation:1,townCity:1,storeName:1,description:1,country:1,region:1,businessCertificateNumber:1,businessType:1,businessDocumentKeys:1,ghanaCardFrontKey:1,ghanaCardBackKey:1,passportPhotoKey:1,updatedAt:1}});
 return NextResponse.json({
  status:user.sellerStatus||profile?.status||"not_applied",
  storeName:profile?.storeName||"",
  businessCertificateNumber:profile?.businessCertificateNumber||"",
  businessType:profile?.businessType||user.businessType||"",
  legalFirstName:profile?.legalFirstName||user.firstName||"",
  legalSurname:profile?.legalSurname||user.surname||"",
  dateOfBirth:profile?.dateOfBirth||"",
  ghanaCardNumber:profile?.ghanaCardNumber||"",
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
  if (!canStartSellerOnboarding(user.role, user.sellerStatus)) return NextResponse.json({ error: "This account is not eligible to start seller onboarding." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "approved") return NextResponse.json({ error: "Your seller account is already approved. Use the Seller Centre to manage your store; this endpoint cannot restart or downgrade your approval." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "pending") return NextResponse.json({ error: "Your seller registration has already been submitted and is awaiting review. You do not need to register again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "suspended") return NextResponse.json({ error: "Your seller account is suspended. Contact support for review instead of submitting a new application." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const existingProfile = await db.collection("seller_profiles").findOne(
    { userId: user._id },
    { projection: { status: 1 } }
  );
  if (user.sellerStatus === "pending" || existingProfile?.status === "pending") {
    return NextResponse.json(
      { error: "Your seller application is already under review. You cannot submit another application until the review is complete. Contact support if you need to correct your details." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (user.sellerStatus === "approved" || existingProfile?.status === "approved") {
    return NextResponse.json({ error: "Your seller account is already approved. Use the Seller Centre to manage your store." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  if (user.sellerStatus === "suspended" || existingProfile?.status === "suspended") {
    return NextResponse.json({ error: "Your seller account is suspended. Contact support for review." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const legalFirstName = typeof body?.legalFirstName === "string" ? body.legalFirstName.trim().slice(0, 100) : "";
  const legalSurname = typeof body?.legalSurname === "string" ? body.legalSurname.trim().slice(0, 100) : "";
  const dateOfBirth = typeof body?.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
  const ghanaCardNumber = typeof body?.ghanaCardNumber === "string" ? body.ghanaCardNumber.trim().toUpperCase() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim().slice(0, 40) : "";
  const ghanaPostGpsAddress = typeof body?.ghanaPostGpsAddress === "string" ? body.ghanaPostGpsAddress.trim().toUpperCase().slice(0, 30) : "";
  const shopLocation = typeof body?.shopLocation === "string" ? body.shopLocation.trim().slice(0, 200) : "";
  const townCity = typeof body?.townCity === "string" ? body.townCity.trim().slice(0, 100) : "";
  const storeName = typeof body?.storeName === "string" ? body.storeName.trim().slice(0, 100) : "";
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 1000) : "";
  const country = typeof body?.country === "string" ? body.country.trim().slice(0, 80) : "";
  const region = typeof body?.region === "string" ? body.region.trim().slice(0, 80) : "";
  const businessCertificateNumber = typeof body?.businessCertificateNumber === "string" ? body.businessCertificateNumber.trim().slice(0, 100) : "";
  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
  const allowedGhanaRegions = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];
  const businessType = typeof body?.businessType === "string" ? body.businessType.trim().toLowerCase() : "";
  const consent = body?.consent === true;

  if (!legalFirstName || !legalSurname || !dateOfBirth || !phone || !ghanaPostGpsAddress || !townCity || !shopLocation || !storeName || !country || !allowedGhanaRegions.includes(region) || !allowedBusinessTypes.includes(businessType)) {
    return NextResponse.json({ error: "Complete all required identity, contact and store fields, and choose one of Ghana’s 16 regions." }, { status: 400 });
  }
  if (!/^GHA-[0-9]{9}-[0-9]$/.test(ghanaCardNumber)) {
    return NextResponse.json({ error: "Enter a valid Ghana Card number in the format GHA-XXXXXXXXX-X." }, { status: 400 });
  }
  const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== dateOfBirth) {
    return NextResponse.json({ error: "Enter a valid date of birth." }, { status: 400 });
  }
  const account = await db.collection("users").findOne({ _id: user._id }, { projection: { dateOfBirth: 1 } });
  if (!account || account.dateOfBirth !== dateOfBirth) {
    return NextResponse.json({ error: "Use the date of birth already recorded on your account. Contact support if it needs correction." }, { status: 400 });
  }
  const nowUtc = new Date();
  const todayUtc = new Date(Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate()));
  if (birthDate >= todayUtc) return NextResponse.json({ error: "Date of birth must be in the past." }, { status: 400 });
  let age = todayUtc.getUTCFullYear() - birthDate.getUTCFullYear();
  if (todayUtc.getUTCMonth() < birthDate.getUTCMonth() || (todayUtc.getUTCMonth() === birthDate.getUTCMonth() && todayUtc.getUTCDate() < birthDate.getUTCDate())) age--;
  if (age < 18) return NextResponse.json({ error: "Seller accounts are available to adults aged 18 or older." }, { status: 403 });
  if (!consent) return NextResponse.json({ error: "Consent to seller identity verification is required." }, { status: 400 });
  if (!canStartSellerOnboarding(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "This account is not eligible to start seller onboarding." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const uploadedIdentity = await db.collection("seller_profiles").findOne(
    { userId: user._id },
    { projection: { ghanaCardFrontKey: 1, ghanaCardBackKey: 1, passportPhotoKey: 1 } }
  );
  if (!uploadedIdentity?.ghanaCardFrontKey || !uploadedIdentity?.ghanaCardBackKey || !uploadedIdentity?.passportPhotoKey) {
    return NextResponse.json({ error: "Upload the front and back of your Ghana Card and your passport-size photo before submitting your seller application." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  await db.collection("seller_profiles").updateOne(
    { userId: user._id },
    {
      $set: { userId: user._id, legalFirstName, legalSurname, dateOfBirth, ghanaCardNumber, phone, ghanaPostGpsAddress, townCity, shopLocation, businessCertificateNumber, storeName, description, country, region, businessType, consentGivenAt: new Date(), status: "pending", updatedAt: new Date() },
      $setOnInsert: { createdAt: new Date() }
    },
    { upsert: true }
  );
  await db.collection("users").updateOne(
    { _id: user._id },
    { $set: { role: "seller", sellerStatus: "pending", businessType, updatedAt: new Date() } }
  );
  const client = await getMongoClient();
  const session = client.startSession();
  const submittedAt = new Date();
  try {
    await session.withTransaction(async () => {
      const currentUser = await db.collection("users").findOne(
        { _id: user._id, role: { $in: ["buyer", "seller"] }, sellerStatus: { $nin: ["pending", "approved", "suspended"] } },
        { session, projection: { _id: 1 } }
      );
      if (!currentUser) throw new Error("SELLER_APPLICATION_ACCOUNT_CONFLICT");

      const currentProfile = await db.collection("seller_profiles").findOne(
        { userId: user._id },
        { session, projection: { status: 1 } }
      );
      if (["pending", "approved", "suspended"].includes(String(currentProfile?.status || ""))) {
        throw new Error("SELLER_APPLICATION_PROFILE_CONFLICT");
      }

      const profileUpdate = await db.collection("seller_profiles").updateOne(
        { userId: user._id },
        {
          $set: {
            userId: user._id,
            legalFirstName,
            legalSurname,
            dateOfBirth,
            ghanaCardNumber,
            phone,
            ghanaPostGpsAddress,
            townCity,
            shopLocation,
            businessCertificateNumber,
            storeName,
            description,
            country,
            region,
            businessType,
            consentGivenAt: submittedAt,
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

      const userUpdate = await db.collection("users").updateOne(
        { _id: user._id, role: { $in: ["buyer", "seller"] }, sellerStatus: { $nin: ["pending", "approved", "suspended"] } },
        { $set: { role: "seller", sellerStatus: "pending", businessType, updatedAt: submittedAt } },
        { session }
      );
      if (userUpdate.modifiedCount !== 1) throw new Error("SELLER_APPLICATION_ACCOUNT_CONFLICT");
    });

    return NextResponse.json({ ok: true, status: "pending", message: "Seller application submitted for review." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "SELLER_APPLICATION_ACCOUNT_CONFLICT") {
      return NextResponse.json({ error: "Your account changed while the application was being submitted. Refresh the page and check your seller status." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof Error && error.message === "SELLER_APPLICATION_PROFILE_CONFLICT") {
      return NextResponse.json({ error: "A seller application already exists or changed while you were submitting. Refresh the page and check its status." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Seller application submission failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Could not safely save your seller application. Please try again." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }
}
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canAccessSellerOnboarding(user.role)) return NextResponse.json({ error: "Seller onboarding is available to buyer and seller accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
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
    return NextResponse.json({ error: "Submit your seller application first before updating the certificate." }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    certificateVerificationStatus: businessCertificateNumber ? "pending" : "not_provided",
    message: businessCertificateNumber
      ? "Business certificate saved. Your request for free verification is pending review."
      : "Business certificate cleared. This field is optional and your existing seller application remains unchanged."
  });
}
