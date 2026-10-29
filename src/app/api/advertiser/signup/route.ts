import { NextResponse } from "next/server";
import { cleanEmail, cleanPhone, createSession, getCurrentUser, hashPassword } from "@/lib/auth";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const LEGAL_VERSION = "2026-10-29";

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return fail("Account service is not configured.", 503);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Invalid request.");
  const currentUser = await getCurrentUser();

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
  if (!currentUser && (password.length < 8 || password.length > 128)) return fail("Password must be 8–128 characters.");
  if (!legalConsent || body.legalVersion !== LEGAL_VERSION) return fail("Review and accept the current Terms, Privacy Policy and advertising policies to create your account.");

  const db = await getDatabase();
  if (currentUser && !canUseAdvertiserSelfService(currentUser.role, currentUser.sellerStatus)) {
    return fail("This signed-in account cannot create an advertiser profile. Please use an eligible customer or seller account.", 403);
  }

  const existingApplication = await db.collection("advertiser_applications").findOne({
    $or: [
      ...(currentUser ? [{ userId: currentUser._id }] : []),
      { email, status: { $in: ["pending", "approved"] } }
    ],
    status: { $in: ["pending", "approved"] }
  });
  if (existingApplication) {
    if (currentUser && String(existingApplication.userId) === String(currentUser._id)) {
      return fail("This login already has a pending or approved business account. Open your advertiser dashboard.", 409);
    }
    return fail("A business application already exists for this email. Sign in with the account that owns it or contact support.", 409);
  }

  const now = new Date();
  let accountId = currentUser?._id;
  let createdAccount = false;
  if (!currentUser) {
    const duplicate = await db.collection("users").findOne({ $or: [{ email }, { phone }] });
    if (duplicate) return fail("An account already exists with this email or phone. Sign in first, then create your business profile using that login.", 409);
    const userResult = await db.collection("users").insertOne({
      firstName, surname, email, phone, passwordHash: await hashPassword(password),
      role: "buyer", sellerStatus: "not_seller", verified: false,
      accountProfiles: [{ type: "personal", key: "personal", label: "Personal profile", createdAt: now }],
      advertiserAccount: true,
      legalAcceptance: { accepted: true, policyVersion: LEGAL_VERSION, acceptedAt: now, accountType: "advertiser" },
      createdAt: now, updatedAt: now
    });
    accountId = userResult.insertedId;
    createdAccount = true;
  } else {
    await db.collection("users").updateOne(
      { _id: currentUser._id },
      { $set: { advertiserAccount: true, updatedAt: now, "legalAcceptance.advertiser": { accepted: true, policyVersion: LEGAL_VERSION, acceptedAt: now } }, $addToSet: { accountProfiles: { type: "personal", key: "personal", label: "Personal profile" } } }
    );
  }

  try {
    await db.collection("advertiser_applications").insertOne({
      userId: accountId,
      advertiserUserId: accountId,
      businessName, contactName: `${firstName} ${surname}`, email, phone,
      country, category, website, registrationNumber,
      status: "pending", createdAt: now, updatedAt: now
    });
    if (createdAccount && accountId) await createSession(accountId);
  } catch {
    await db.collection("advertiser_applications").deleteOne({ userId: accountId, status: "pending" });
    if (createdAccount && accountId) await db.collection("users").deleteOne({ _id: accountId });
    return fail("We could not finish setting up your company account. Please try again.", 500);
  }

  return NextResponse.json({
    ok: true,
    user: { firstName, surname, email, phone, role: currentUser?.role || "buyer", sellerStatus: currentUser?.sellerStatus || "not_seller", advertiserAccount: true },
    redirectTo: "/advertise",
    message: currentUser
      ? "Your business profile has been linked to your existing login. Your company application is pending review."
      : "Your login and personal buyer profile are ready, and your company advertising profile is linked. Use the profile switcher to move between shopping, seller tools when approved, and company campaigns."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
