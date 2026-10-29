import { NextResponse } from "next/server";
import { cleanEmail, cleanPhone, createSession, hashPassword } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const LEGAL_VERSION = "2026-10-27";

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return fail("Account service is not configured.", 503);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Invalid request.");

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const businessName = typeof body.businessName === "string" ? body.businessName.trim().slice(0, 160) : "";
  const email = cleanEmail(body.email);
  const phone = cleanPhone(body.phone);
  const password = typeof body.password === "string" ? body.password : "";
  const country = typeof body.country === "string" ? body.country.trim().slice(0, 80) : "";
  const category = typeof body.category === "string" ? body.category.trim().slice(0, 100) : "";
  const website = typeof body.website === "string" ? body.website.trim().slice(0, 500) : "";
  const registrationNumber = typeof body.registrationNumber === "string" ? body.registrationNumber.trim().slice(0, 120) : "";
  const legalConsent = body.legalConsent === true;
  if (!firstName || !surname || !businessName || !country || !category) return fail("First name, surname, company name, country and business category are required.");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid business email address. It will be your login username.");
  if (!phone || phone.length < 7 || phone.length > 20) return fail("Enter a valid contact phone number, including the country code.");
  if (website && !/^https?:\/\//i.test(website)) return fail("Website must start with https:// or http://.");
  if (password.length < 8 || password.length > 128) return fail("Password must be 8–128 characters.");
  if (!legalConsent || body.legalVersion !== LEGAL_VERSION) return fail("Review and accept the current Terms, Privacy Policy and advertising policies to create your account.");

  const db = await getDatabase();
  const duplicate = await db.collection("users").findOne({ $or: [{ email }, { phone }] });
  if (duplicate) return fail("An account already exists with this email or phone. Sign in instead, or use account recovery.", 409);
  const existingApplication = await db.collection("advertiser_applications").findOne({ email, status: { $in: ["pending", "approved"] } });
  if (existingApplication) return fail("A company application already exists for this email. Sign in or contact support to recover access.", 409);

  const now = new Date();
  const userResult = await db.collection("users").insertOne({
    firstName, surname, email, phone, passwordHash: await hashPassword(password),
    role: "buyer", sellerStatus: "not_seller", verified: false,
    advertiserAccount: true,
    legalAcceptance: { accepted: true, policyVersion: LEGAL_VERSION, acceptedAt: now, accountType: "advertiser" },
    createdAt: now, updatedAt: now
  });

  try {
    await db.collection("advertiser_applications").insertOne({
      userId: userResult.insertedId,
      advertiserUserId: userResult.insertedId,
      businessName, contactName: `${firstName} ${surname}`, email, phone,
      country, category, website, registrationNumber,
      status: "pending", createdAt: now, updatedAt: now
    });
    await createSession(userResult.insertedId);
  } catch {
    await db.collection("advertiser_applications").deleteOne({ userId: userResult.insertedId, status: "pending" });
    await db.collection("users").deleteOne({ _id: userResult.insertedId });
    return fail("We could not finish setting up your company account. Please try again.", 500);
  }

  return NextResponse.json({
    ok: true,
    user: { firstName, surname, email, phone, role: "buyer", sellerStatus: "not_seller", advertiserAccount: true },
    redirectTo: "/advertise",
    message: "Your company account is created. Your company application is pending review. You can now prepare campaigns, but they will not run until approved and billing is configured."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
