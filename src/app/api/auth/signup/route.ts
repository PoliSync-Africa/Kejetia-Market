import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { cleanEmail, cleanPhone, createSession, hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return jsonError("Account service is not configured.", 503);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return jsonError("Invalid request.");

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const email = cleanEmail(body.email);
  const phone = cleanPhone(body.phone);
  const password = typeof body.password === "string" ? body.password : "";
  const dateOfBirth = typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
  if (body.accountType === "seller" || body.sellerProfile) {
    return jsonError("Buyer accounts are created here. To sell on Kejetia Market, create a buyer account first, then submit a separate seller application from the Seller Centre.", 400);
  }
  const wantsSeller = false;
  const legalConsent = body.legalConsent === true;
  const legalVersion = typeof body.legalVersion === "string" ? body.legalVersion.trim() : "";

  if (!firstName || !surname) return jsonError("First name and surname are required.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return jsonError("Date of birth is required.");
  const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== dateOfBirth) return jsonError("Enter a valid date of birth.");
  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  if (birthDate >= todayUtc) return jsonError("Date of birth must be in the past.");
  let age = todayUtc.getUTCFullYear() - birthDate.getUTCFullYear();
  if (todayUtc.getUTCMonth() < birthDate.getUTCMonth() || (todayUtc.getUTCMonth() === birthDate.getUTCMonth() && todayUtc.getUTCDate() < birthDate.getUTCDate())) age--;
  if (age < 18 && wantsSeller) return jsonError("Seller applications are available only to adults aged 18 or older.", 403);
  if (age < 18) return jsonError("A parent or legal guardian must complete the required consent process before a person under 18 can create an account. Please contact Kejetia Market support for guidance.", 403);
  if (!legalConsent || legalVersion !== "2026-10-27") return jsonError("You must review and agree to the current Terms and Conditions and applicable platform policies before creating an account.");
  if (!email && !phone) return jsonError("Provide an email address or phone number.");
  if (password.length < 8 || password.length > 128) return jsonError("Password must be 8–128 characters.");

  const seller = body.sellerProfile && typeof body.sellerProfile === "object" ? body.sellerProfile : null;
  const sellerProfile = wantsSeller ? {
    legalFirstName: typeof seller?.legalFirstName === "string" ? seller.legalFirstName.trim().slice(0, 100) : "",
    legalSurname: typeof seller?.legalSurname === "string" ? seller.legalSurname.trim().slice(0, 100) : "",
    dateOfBirth,
    ghanaCardNumber: typeof seller?.ghanaCardNumber === "string" ? seller.ghanaCardNumber.trim().toUpperCase() : "",
    phone: typeof seller?.phone === "string" ? cleanPhone(seller.phone) : "",
    ghanaPostGpsAddress: typeof seller?.ghanaPostGpsAddress === "string" ? seller.ghanaPostGpsAddress.trim().toUpperCase().slice(0, 30) : "",
    shopLocation: typeof seller?.shopLocation === "string" ? seller.shopLocation.trim().slice(0, 200) : "",
    townCity: typeof seller?.townCity === "string" ? seller.townCity.trim().slice(0, 100) : "",
    storeName: typeof seller?.storeName === "string" ? seller.storeName.trim().slice(0, 100) : "",
    description: typeof seller?.description === "string" ? seller.description.trim().slice(0, 1000) : "",
    country: typeof seller?.country === "string" ? seller.country.trim().slice(0, 80) : "",
    region: typeof seller?.region === "string" ? seller.region.trim().slice(0, 80) : "",
    businessCertificateNumber: typeof seller?.businessCertificateNumber === "string" ? seller.businessCertificateNumber.trim().slice(0, 100) : "",
    businessType: typeof seller?.businessType === "string" ? seller.businessType.trim().toLowerCase() : "",
    consent: seller?.consent === true,
  } : null;

  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
  const allowedGhanaRegions = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];
  if (wantsSeller) {
    if (!sellerProfile || !sellerProfile.legalFirstName || !sellerProfile.legalSurname || !sellerProfile.dateOfBirth || !sellerProfile.phone || !sellerProfile.ghanaPostGpsAddress || !sellerProfile.townCity || !sellerProfile.shopLocation || !sellerProfile.storeName || sellerProfile.country !== "Ghana" || !allowedGhanaRegions.includes(sellerProfile.region) || !allowedBusinessTypes.includes(sellerProfile.businessType)) {
      return jsonError("Complete all required seller identity, contact, location and shop details.");
    }
    if (!/^GHA-[0-9]{9}-[0-9]$/.test(sellerProfile.ghanaCardNumber)) return jsonError("Enter a valid Ghana Card number in the format GHA-XXXXXXXXX-X.");
    const birthDate = new Date(sellerProfile.dateOfBirth);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sellerProfile.dateOfBirth) || Number.isNaN(birthDate.getTime()) || birthDate >= new Date()) return jsonError("Enter a valid date of birth in the past.");
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    if (today.getMonth() < birthDate.getMonth() || (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())) age--;
    if (age < 18) return jsonError("Seller accounts are available to adults aged 18 or older.", 403);
    if (!sellerProfile.consent) return jsonError("Consent to seller identity verification is required.");
  }

  const db = await getDatabase();
  const duplicate = await db.collection("users").findOne({
    $or: [
      ...(email ? [{ email }] : []),
      ...(phone ? [{ phone }] : [])
    ]
  });
  if (duplicate) return jsonError("An account already exists with those details.", 409);

  const now = new Date();
  const passwordHash = await hashPassword(password);
  const result = await db.collection("users").insertOne({
    firstName,
    surname,
    email: email || undefined,
    phone: phone || undefined,
    passwordHash,
    dateOfBirth,
    ageCategory: age >= 18 ? "adult" : "minor",
    role: wantsSeller ? "seller" : "buyer",
    sellerStatus: wantsSeller ? "pending" : "not_seller",
    ...(wantsSeller ? { businessType: sellerProfile?.businessType } : {}),
    verified: false,
    legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: now, accountType: wantsSeller ? "seller" : "buyer" },
    createdAt: now,
    updatedAt: now
  });

  if (wantsSeller && sellerProfile) {
    try {
      await db.collection("seller_profiles").insertOne({
        userId: result.insertedId,
        legalFirstName: sellerProfile.legalFirstName,
        legalSurname: sellerProfile.legalSurname,
        dateOfBirth: sellerProfile.dateOfBirth,
        ghanaCardNumber: sellerProfile.ghanaCardNumber,
        phone: sellerProfile.phone,
        ghanaPostGpsAddress: sellerProfile.ghanaPostGpsAddress,
        townCity: sellerProfile.townCity,
        shopLocation: sellerProfile.shopLocation,
        storeName: sellerProfile.storeName,
        description: sellerProfile.description,
        country: sellerProfile.country,
        region: sellerProfile.region,
        businessCertificateNumber: sellerProfile.businessCertificateNumber,
        businessType: sellerProfile.businessType,
        consentGivenAt: now,
        status: "pending",
        createdAt: now,
        updatedAt: now
      });
    } catch (error) {
      await db.collection("users").deleteOne({ _id: result.insertedId });
      throw error;
    }
  }

  await createSession(result.insertedId);
  return NextResponse.json({
    user: { firstName, surname, email: email || null, phone: phone || null, role: wantsSeller ? "seller" : "buyer", sellerStatus: wantsSeller ? "pending" : "not_seller", businessType: wantsSeller ? sellerProfile?.businessType : null },
    message: wantsSeller ? "Seller registration received. Your account is pending approval." : "Account created."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
