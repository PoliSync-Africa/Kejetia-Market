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
 const profile=await db.collection("seller_profiles").findOne({userId:user._id},{projection:{status:1,storeName:1,businessCertificateNumber:1,businessType:1,updatedAt:1}});
 const statuses = [user.sellerStatus, profile?.status];
 const status = statuses.includes("suspended")
  ? "suspended"
  : statuses.includes("approved")
    ? "approved"
    : statuses.includes("pending")
      ? "pending"
      : user.sellerStatus || profile?.status || "not_applied";
 return NextResponse.json({status,storeName:profile?.storeName||"",businessCertificateNumber:profile?.businessCertificateNumber||"",businessType:profile?.businessType||user.businessType||"",role:user.role},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!canStartSellerOnboarding(user.role, user.sellerStatus)) return NextResponse.json({ error: "This account is not eligible to start seller onboarding." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (user.role === "seller" && user.sellerStatus === "approved") return NextResponse.json({ error: "Your seller account is already approved. Use the Seller Centre to manage your store; this endpoint cannot restart or downgrade your approval." }, { status: 409, headers: { "Cache-Control": "no-store" } });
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
