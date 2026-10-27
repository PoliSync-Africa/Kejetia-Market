import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
export const dynamic = "force-dynamic";
export async function GET() {
 const user=await getCurrentUser();
 if(!user) return NextResponse.json({error:"Authentication required."},{status:401});
 const db=await getDatabase();
 const profile=await db.collection("seller_profiles").findOne({userId:user._id},{projection:{status:1,storeName:1,businessCertificateNumber:1,businessType:1,updatedAt:1}});
 return NextResponse.json({status:user.sellerStatus||profile?.status||"not_applied",storeName:profile?.storeName||"",businessCertificateNumber:profile?.businessCertificateNumber||"",businessType:profile?.businessType||user.businessType||"",role:user.role},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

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
  if (!/^\\+233(?:20|23|24|25|26|27|28|29|50|53|54|55|56|57|59)[0-9]{7}$/.test(phone)) {\n    return NextResponse.json({ error: "Enter a valid Ghana mobile number in international format, for example +233241234567. Do not use spaces or dashes." }, { status: 400 });\n  }\n  if (!/^\+233(?:20|23|24|25|26|27|28|29|50|53|54|55|56|57|59)[0-9]{7}$/.test(phone)) {
    return NextResponse.json({ error: "Enter a valid Ghana mobile number in international format, for example +233241234567. Do not use spaces or dashes." }, { status: 400 });
  }
  if (!/^GHA-[0-9]{9}-[0-9]$/.test(ghanaCardNumber)) {
    return NextResponse.json({ error: "Enter a valid Ghana Card number in the format GHA-XXXXXXXXX-X." }, { status: 400 });
  }
  const birthDate = new Date(dateOfBirth);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(birthDate.getTime()) || birthDate >= new Date()) {
    return NextResponse.json({ error: "Enter a valid date of birth in the past." }, { status: 400 });
  }
  if (!consent) return NextResponse.json({ error: "Consent to seller identity verification is required." }, { status: 400 });
  if (["super_admin", "admin", "staff"].includes(user.role)) {
    return NextResponse.json({ error: "This account type does not need seller onboarding." }, { status: 400 });
  }

  const db = await getDatabase();
  const account = await db.collection("users").findOne({ _id: user._id }, { projection: { firstName: 1, surname: 1, dateOfBirth: 1, ghanaCardNumber: 1 } });
  const normalizeName = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
  if (!account || normalizeName(legalFirstName) !== normalizeName(String(account.firstName || "")) || normalizeName(legalSurname) !== normalizeName(String(account.surname || "")) || dateOfBirth !== account.dateOfBirth || ghanaCardNumber !== account.ghanaCardNumber) {
    return NextResponse.json({ error: "Your legal first name, surname, date of birth and Ghana Card number must match the details recorded when you created your seller account. Correct the account details or contact support if they are incorrect." }, { status: 400 });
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
