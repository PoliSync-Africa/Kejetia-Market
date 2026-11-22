import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";

export const dynamic = "force-dynamic";

const textField = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to your existing Customer or Vendor Account before creating a Business Account." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "Only Customer or Vendor Accounts may create a Business Account. Staff and Super Admin accounts cannot use Business Account self-service." }, { status: 403, headers: { "Cache-Control": "no-store" } });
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
  const phone = textField(body?.phone, 40);
  const country = textField(body?.country, 80);
  const category = textField(body?.category, 100);
  const website = textField(body?.website, 500);
  const registrationNumber = textField(body?.registrationNumber, 120);
  const objective = textField(body?.objective, 100);

  if (!businessName || !contactName || !country || !category || (!email && !phone)) {
    return NextResponse.json({ error: "Business name, contact name, country, category and email or phone are required." }, { status: 400 });
  }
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
  if (existing) return NextResponse.json({ error: "You already have a Business Account linked to this login.", status: existing.status }, { status: 409 });

  const now = new Date();
  const result = await db.collection("advertiser_applications").insertOne({
    // Self-service Business Accounts are already owned by the signed-in account.
    // Set both ownership fields so legacy activation invitations cannot claim them.
    userId: user._id,
    advertiserUserId: user._id,
    businessName, contactName, email, phone, country, category, website,
    registrationNumber, objective,
    status: "approved",
    accountType: "business",
    createdAt: now, updatedAt: now, approvedAt: now, approvedBy: "self-service-registration"
  });

  await db.collection("users").updateOne(
    { _id: user._id },
    { $set: { advertiserAccount: true, updatedAt: now } }
  );
  const notificationKey = `business-account-created:${result.insertedId.toString()}`;
  try {
    await db.collection("notifications").updateOne(
      { key: notificationKey },
      { $setOnInsert: { key: notificationKey, recipientId: user._id, type: "business_update", businessId: result.insertedId.toString(), event: "business_account_created", title: "Business Account created", message: `${businessName} has been linked to your existing Kejetia Market account. You can now manage advertisements; each campaign still requires applicable review and verified payment.`, metadata: { href: "/advertise" }, read: false, createdAt: now } },
      { upsert: true }
    );
  } catch {
    // Notification persistence is best-effort and must not undo Business Account creation.
  }

  return NextResponse.json({
    ok: true,
    applicationId: result.insertedId.toString(),
    status: "approved",
    message: "Your Business Account has been created and linked. You can now manage advertisements; campaign approval and payment requirements still apply."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}


export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your advertiser application." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) {
    return NextResponse.json({ error: "Only eligible Customer or Vendor Accounts may update Business Account details." }, { status: 403, headers: { "Cache-Control": "no-store" } });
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
  const phone = textField(body?.phone, 40);
  const country = textField(body?.country, 80);
  const category = textField(body?.category, 100);
  const website = textField(body?.website, 500);
  const registrationNumber = textField(body?.registrationNumber, 120);
  const objective = textField(body?.objective, 100);

  if (!businessName || !contactName || !country || !category || (!email && !phone)) {
    return NextResponse.json({ error: "Business name, contact name, country, category and email or phone are required." }, { status: 400 });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid business email address." }, { status: 400 });
  }
  if (website && !/^https?:\/\//i.test(website)) {
    return NextResponse.json({ error: "Website must start with https:// or http://." }, { status: 400 });
  }

  const db = await getDatabase();
  const now = new Date();
  const result = await db.collection("advertiser_applications").updateOne(
    { userId: user._id, status: { $in: ["pending", "approved"] } },
    { $set: { businessName, contactName, email, phone, country, category, website, registrationNumber, objective, updatedAt: now } }
  );
  if (!result.matchedCount) {
    return NextResponse.json({ error: "No editable Business Account is linked to this login. Create one from your existing account first." }, { status: 409 });
  }
  try {
    const account = await db.collection("advertiser_applications").findOne({ userId: user._id, status: { $in: ["pending", "approved"] } }, { projection: { _id: 1, businessName: 1 } });
    if (account) {
      const notificationKey = `business-account-updated:${account._id.toString()}:${now.getTime()}`;
      await db.collection("notifications").updateOne(
        { key: notificationKey },
        { $setOnInsert: { key: notificationKey, recipientId: user._id, type: "business_update", businessId: account._id.toString(), event: "business_account_updated", title: "Business Account updated", message: `${String(account.businessName || businessName)} profile details were updated. Existing advertisements remain subject to their individual review and payment status.`, metadata: { href: "/advertise" }, read: false, createdAt: now } },
        { upsert: true }
      );
    }
  } catch {
    // Notifications are best-effort; successful profile edits must remain saved.
  }
  return NextResponse.json({ ok: true, status: "approved", message: "Business Account details updated. Campaigns remain subject to applicable review and payment checks." }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view advertiser applications." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "Business Account self-service is available to Customer and eligible Vendor Accounts only." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const items = await db.collection("advertiser_applications")
    .find({ userId: user._id })
    .project({ businessName: 1, contactName: 1, email: 1, phone: 1, country: 1, category: 1, website: 1, registrationNumber: 1, objective: 1, status: 1, reviewNote: 1, createdAt: 1, updatedAt: 1 })
    .sort({ updatedAt: -1 }).limit(20).toArray();
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
