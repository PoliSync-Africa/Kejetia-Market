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
  const wantsSeller = body.accountType === "seller";
  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"] as const;
  const businessType = typeof body.businessType === "string" ? body.businessType.trim().toLowerCase() : "";
  const dateOfBirth = typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
  const ghanaCardNumber = typeof body.ghanaCardNumber === "string" ? body.ghanaCardNumber.trim().toUpperCase() : "";
  const sellerConsent = body.sellerConsent === true;
  const legalConsent = body.legalConsent === true;
  const legalVersion = typeof body.legalVersion === "string" ? body.legalVersion.trim() : "";

  if (!firstName || !surname) return jsonError("First name and surname are required.");
  if (!legalConsent || legalVersion !== "2026-10-27") return jsonError("You must review and agree to the current Terms and Conditions and applicable platform policies before creating an account.");
  if (!email && !phone) return jsonError("Provide an email address or phone number.");
  if (phone && !/^\+233(?:20|23|24|25|26|27|28|29|50|53|54|55|56|57|59)[0-9]{7}$/.test(phone)) return jsonError("Enter a valid Ghana mobile number in international format, for example +233241234567. Do not use spaces or dashes.");
  if (password.length < 8 || password.length > 128) return jsonError("Password must be 8–128 characters.");
  if (wantsSeller) {
    if (!allowedBusinessTypes.includes(businessType as (typeof allowedBusinessTypes)[number])) return jsonError("Choose a valid business type: Retail, Wholesale, Suppliers or Manufacturers.");
    if (!/^GHA-[0-9]{9}-[0-9]$/.test(ghanaCardNumber)) return jsonError("Enter a valid Ghana Card number in the format GHA-XXXXXXXXX-X.");
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(dateOfBirth) || Number.isNaN(new Date(dateOfBirth).getTime())) return jsonError("Enter a valid date of birth.");
    const birth = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
    if (birth >= today || age < 18) return jsonError("Seller accounts are available to adults aged 18 or older.");
    if (!sellerConsent) return jsonError("Consent to seller identity verification is required.");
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
    role: "buyer",
    sellerStatus: "not_seller",
    ...(wantsSeller ? { businessType } : {}),
    verified: false,
    legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: now, accountType: wantsSeller ? "seller" : "buyer" },
    createdAt: now,
    updatedAt: now
  });

  if (wantsSeller) {
    await db.collection("seller_profiles").updateOne(
      { userId: result.insertedId },
      { $set: {
          userId: result.insertedId,
          legalFirstName: firstName,
          legalSurname: surname,
          dateOfBirth,
          ghanaCardNumber,
          phone: phone || "",
          businessType,
          consentGivenAt: now,
          createdAt: now,
          updatedAt: now
        } },
      { upsert: true }
    );
  }

  await createSession(result.insertedId);
  return NextResponse.json({
    user: { firstName, surname, email: email || null, phone: phone || null, role: "buyer", sellerStatus: "not_seller", businessType: wantsSeller ? businessType : null },
    message: wantsSeller ? "Account created securely. Continue to the Seller Centre to complete your full seller application." : "Account created."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
