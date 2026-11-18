import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";

export const dynamic = "force-dynamic";

const textField = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to apply to advertise." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "Only customer or seller accounts may apply to advertise. Staff and Super Admin accounts cannot use advertiser self-service." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const businessName = textField(body?.businessName, 160);
  const contactName = textField(body?.contactName, 120);
  const email = textField(body?.email, 254).toLowerCase();
  const submittedPhone = textField(body?.phone, 40);
  const phone = submittedPhone ? (normalizeGhanaMobilePhone(submittedPhone) || "") : "";
  const country = textField(body?.country, 80);
  const category = textField(body?.category, 100);
  const website = textField(body?.website, 500);
  const registrationNumber = textField(body?.registrationNumber, 120);
  const objective = textField(body?.objective, 100);

  if (!businessName || !contactName || !country || !category || (!email && !phone)) {
    return NextResponse.json({ error: "Business name, contact name, country, category and email or phone are required." }, { status: 400 });
  }
  if (submittedPhone && !phone) return NextResponse.json({ error: "Enter a mobile number exactly in this format: +23354 followed by seven digits (for example +233541234567)." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid business email address." }, { status: 400 });
  }
  if (website && !/^https?:\/\//i.test(website)) {
    return NextResponse.json({ error: "Website must start with https:// or http://." }, { status: 400 });
  }

  const db = await getDatabase();
  const existing = await db.collection("advertiser_applications").findOne({
    userId: user._id,
    status: { $in: ["pending", "approved"] }
  });
  if (existing) return NextResponse.json({ error: "You already have a pending or approved advertiser application.", status: existing.status }, { status: 409 });

  const now = new Date();
  const result = await db.collection("advertiser_applications").insertOne({
    userId: user._id,
    businessName, contactName, email, phone, country, category, website,
    registrationNumber, objective,
    status: "pending",
    createdAt: now, updatedAt: now
  });

  return NextResponse.json({
    ok: true,
    applicationId: result.insertedId.toString(),
    status: "pending",
    message: "Your advertiser application has been submitted for review."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}


export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your advertiser application." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "Only eligible customer or seller accounts may update advertiser applications." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const businessName = textField(body?.businessName, 160);
  const contactName = textField(body?.contactName, 120);
  const email = textField(body?.email, 254).toLowerCase();
  const submittedPhone = textField(body?.phone, 40);
  const phone = submittedPhone ? (normalizeGhanaMobilePhone(submittedPhone) || "") : "";
  const country = textField(body?.country, 80);
  const category = textField(body?.category, 100);
  const website = textField(body?.website, 500);
  const registrationNumber = textField(body?.registrationNumber, 120);
  const objective = textField(body?.objective, 100);

  if (!businessName || !contactName || !country || !category || (!email && !phone)) {
    return NextResponse.json({ error: "Business name, contact name, country, category and email or phone are required." }, { status: 400 });
  }
  if (submittedPhone && !phone) return NextResponse.json({ error: "Enter a mobile number exactly in this format: +23354 followed by seven digits (for example +233541234567)." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid business email address." }, { status: 400 });
  }
  if (website && !/^https?:\/\//i.test(website)) {
    return NextResponse.json({ error: "Website must start with https:// or http://." }, { status: 400 });
  }

  const db = await getDatabase();
  const now = new Date();
  const result = await db.collection("advertiser_applications").updateOne(
    { userId: user._id, status: "pending" },
    { $set: { businessName, contactName, email, phone, country, category, website, registrationNumber, objective, updatedAt: now } }
  );
  if (!result.matchedCount) {
    return NextResponse.json({ error: "Only a pending application can be edited here. Approved or rejected applications need administrator review." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, status: "pending", message: "Company details updated. Your application remains under review." }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view advertiser applications." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "Advertiser self-service is available to customer and eligible seller accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const items = await db.collection("advertiser_applications")
    .find({ userId: user._id })
    .project({ businessName: 1, contactName: 1, email: 1, phone: 1, country: 1, category: 1, website: 1, registrationNumber: 1, objective: 1, status: 1, reviewNote: 1, createdAt: 1, updatedAt: 1 })
    .sort({ updatedAt: -1 }).limit(20).toArray();
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
