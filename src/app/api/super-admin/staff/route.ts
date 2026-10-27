import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentUser, cleanEmail, cleanPhone, hashPassword, STAFF_PERMISSIONS, type StaffPermission } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

async function requireSuperAdmin() {
  const user = await getCurrentUser();
  return user?.role === "super_admin" ? user : null;
}

function validPermissions(value: unknown): StaffPermission[] | null {
  if (!Array.isArray(value)) return null;
  if (value.some((item) => typeof item !== "string" || !STAFF_PERMISSIONS.includes(item as StaffPermission))) return null;
  return [...new Set(value as StaffPermission[])];
}

export async function GET() {
  const actor = await requireSuperAdmin();
  if (!actor) return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const staff = await db.collection("users").find({ role: { $in: ["staff", "admin"] } }, {
    projection: { firstName: 1, surname: 1, email: 1, phone: 1, role: 1, staffPermissions: 1, disabledAt: 1, createdAt: 1, lastSeenAt: 1 }
  }).sort({ createdAt: -1 }).limit(200).toArray();
  return NextResponse.json({ staff: staff.map((person) => ({
    id: person._id.toString(), firstName: person.firstName, surname: person.surname,
    email: person.email || null, phone: person.phone || null,
    staffPermissions: Array.isArray(person.staffPermissions) ? person.staffPermissions.filter((p: unknown): p is StaffPermission => STAFF_PERMISSIONS.includes(p as StaffPermission)) : [],
    suspended: Boolean(person.disabledAt), legacyAdmin: person.role === "admin", createdAt: person.createdAt || null, lastSeenAt: person.lastSeenAt || null
  })), permissions: STAFF_PERMISSIONS }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const actor = await requireSuperAdmin();
  if (!actor) return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const email = cleanEmail(body.email);
  const phone = cleanPhone(body.phone);
  const password = typeof body.password === "string" ? body.password : "";
  const permissions = validPermissions(body.permissions);

  if (!firstName || !surname) return NextResponse.json({ error: "First name and surname are required." }, { status: 400 });
  if (!email && !phone) return NextResponse.json({ error: "Provide a staff email address or phone number." }, { status: 400 });
  if (password.length < 12 || password.length > 128) return NextResponse.json({ error: "Staff passwords must be 12–128 characters." }, { status: 400 });
  if (!permissions || permissions.length === 0) return NextResponse.json({ error: "Assign at least one approved staff permission." }, { status: 400 });

  const db = await getDatabase();
  const duplicate = await db.collection("users").findOne({ $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] });
  if (duplicate) return NextResponse.json({ error: "An account already exists with those contact details. Staff access must be assigned deliberately to an existing account after review." }, { status: 409 });

  const now = new Date();
  const result = await db.collection("users").insertOne({
    firstName, surname, email: email || undefined, phone: phone || undefined,
    passwordHash: await hashPassword(password), role: "staff", staffPermissions: permissions,
    verified: false, createdBy: actor._id, createdAt: now, updatedAt: now
  });
  await db.collection("admin_audit_log").insertOne({
    actorId: actor._id, action: "staff_created", targetId: result.insertedId,
    permissions, createdAt: now
  });
  return NextResponse.json({ ok: true, staff: { id: result.insertedId.toString(), firstName, surname, email: email || null, phone: phone || null, staffPermissions: permissions, suspended: false } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const actor = await requireSuperAdmin();
  if (!actor) return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const action = body?.action;
  if (!ObjectId.isValid(id) || !["permissions", "suspend", "restore", "reassign_legacy_admin"].includes(action)) {
    return NextResponse.json({ error: "A valid staff ID and action are required." }, { status: 400 });
  }
  const db = await getDatabase();
  const targetId = new ObjectId(id);
  const target = await db.collection("users").findOne({ _id: targetId, role: { $in: ["staff", "admin"] } });
  if (!target) return NextResponse.json({ error: "Staff account not found." }, { status: 404 });

  const now = new Date();
  if (action === "reassign_legacy_admin") {
    if (target.role !== "admin") return NextResponse.json({ error: "Only a legacy admin account can be reassigned through this action." }, { status: 409 });
    const permissions = validPermissions(body.permissions);
    if (!permissions || permissions.length === 0) return NextResponse.json({ error: "Assign at least one approved staff permission." }, { status: 400 });
    await db.collection("users").updateOne({ _id: targetId, role: "admin" }, { $set: { role: "staff", staffPermissions: permissions, roleReassignedAt: now, roleReassignedBy: actor._id, updatedAt: now }, $unset: { disabledAt: "" } });
    await db.collection("sessions").deleteMany({ userId: targetId });
    await db.collection("admin_audit_log").insertOne({ actorId: actor._id, action: "legacy_admin_reassigned_to_staff", targetId, permissions, createdAt: now });
    return NextResponse.json({ ok: true, role: "staff", staffPermissions: permissions }, { headers: { "Cache-Control": "no-store" } });
  }
  if (target.role !== "staff") return NextResponse.json({ error: "Legacy admin accounts require explicit reassignment first." }, { status: 409 });
  if (action === "permissions") {
    const permissions = validPermissions(body.permissions);
    if (!permissions || permissions.length === 0) return NextResponse.json({ error: "Assign at least one approved staff permission." }, { status: 400 });
    await db.collection("users").updateOne({ _id: targetId, role: "staff" }, { $set: { staffPermissions: permissions, updatedAt: now } });
    await db.collection("admin_audit_log").insertOne({ actorId: actor._id, action: "staff_permissions_updated", targetId, permissions, createdAt: now });
    return NextResponse.json({ ok: true, staffPermissions: permissions }, { headers: { "Cache-Control": "no-store" } });
  }
  if (action === "suspend") {
    await db.collection("users").updateOne({ _id: targetId, role: "staff" }, { $set: { disabledAt: now, updatedAt: now } });
    await db.collection("sessions").deleteMany({ userId: targetId });
  } else {
    await db.collection("users").updateOne({ _id: targetId, role: "staff" }, { $unset: { disabledAt: "" }, $set: { updatedAt: now } });
  }
  await db.collection("admin_audit_log").insertOne({ actorId: actor._id, action: action === "suspend" ? "staff_suspended" : "staff_restored", targetId, createdAt: now });
  return NextResponse.json({ ok: true, suspended: action === "suspend" }, { headers: { "Cache-Control": "no-store" } });
}
