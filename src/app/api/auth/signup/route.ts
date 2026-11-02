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
  const legalConsent = body.legalConsent === true;
  const legalVersion = typeof body.legalVersion === "string" ? body.legalVersion.trim() : "";

  if (!firstName || !surname) return jsonError("First name and surname are required.");
  if (!legalConsent || legalVersion !== "2026-10-27") return jsonError("You must review and agree to the current Terms and Conditions and applicable platform policies before creating an account.");
  if (!email && !phone) return jsonError("Provide an email address or phone number.");
  if (password.length < 8 || password.length > 128) return jsonError("Password must be 8–128 characters.");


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
    verified: false,
    legalAcceptance: { accepted: true, policyVersion: legalVersion, acceptedAt: now, accountType: wantsSeller ? "seller" : "buyer" },
    createdAt: now,
    updatedAt: now
  });



  await createSession(result.insertedId);
  return NextResponse.json({
    user: { firstName, surname, email: email || null, phone: phone || null, role: "buyer", sellerStatus: "not_seller" },
    message: wantsSeller ? "Account created. Continue to Seller Centre to complete your seller application." : "Account created."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
