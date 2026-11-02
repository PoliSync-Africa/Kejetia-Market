import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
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
  if (!canAccessSellerOnboarding(user.role)) return NextResponse.json({ error: "Seller onboarding is available to buyer and seller accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "approved") return NextResponse.json({ error: "Your seller account is already approved. Use the Seller Centre to manage your store; this endpoint cannot restart or downgrade your approval." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "pending") return NextResponse.json({ error: "Your seller registration has already been submitted and is awaiting review. You do not need to register again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "suspended") return NextResponse.json({ error: "Your seller account is suspended. Contact support for review instead of submitting a new application." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const body = await request.json().catch(() => null);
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
  const birthDate = new Date(dateOfBirth);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(birthDate.getTime()) || birthDate >= new Date()) {
    return NextResponse.json({ error: "Enter a valid date of birth in the past." }, { status: 400 });
  }
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  if (today.getMonth() < birthDate.getMonth() || (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())) age--;
  if (age < 18) return NextResponse.json({ error: "Seller accounts are available to adults aged 18 or older." }, { status: 403 });
  if (!consent) return NextResponse.json({ error: "Consent to seller identity verification is required." }, { status: 400 });
  if (!canStartSellerOnboarding(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "This account is not eligible to start seller onboarding." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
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

  return NextResponse.json({ ok: true, status: "pending", message: "Seller application submitted for review." });
}
export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canAccessSellerOnboarding(user.role)) return NextResponse.json({ error: "Seller onboarding is available to buyer and seller accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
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
