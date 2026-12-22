import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { cleanEmail, cleanPhone, hashPassword, STAFF_PERMISSIONS, type StaffPermission } from "@/lib/auth";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

const MAX_STAFF_REQUEST_BODY_BYTES = 256 * 1024;

async function readLimitedJson(request: Request): Promise<{ body: unknown; errorStatus?: 400 | 413 }> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const length = Number(declaredLength);
    if (!Number.isSafeInteger(length) || length < 0) return { body: null, errorStatus: 400 };
    if (length > MAX_STAFF_REQUEST_BODY_BYTES) return { body: null, errorStatus: 413 };
  }

  if (!request.body) return { body: null, errorStatus: 400 };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_STAFF_REQUEST_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        return { body: null, errorStatus: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { body: null, errorStatus: 400 };
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { body: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return { body: null, errorStatus: 400 };
  }
}

async function requireSuperAdmin(requireRecentMfa = false) {
  const user = await getCurrentSuperAdmin({ requireRecentMfa });
  return user;
}

function validPermissions(value: unknown): StaffPermission[] | null {
  if (!Array.isArray(value)) return null;
  if (value.some((item) => typeof item !== "string" || !STAFF_PERMISSIONS.includes(item as StaffPermission))) return null;
  return [...new Set(value as StaffPermission[])];
}

export async function GET() {
  const actor = await requireSuperAdmin(true);
  if (!actor) return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  // Audit privileged access before reading the staff directory. Do not disclose
  // staff records if the audit write fails.
  try {
    await db.collection("admin_audit_log").insertOne({
      actorId: actor._id,
      actorType: "super_admin",
      action: "super_admin_staff_list_viewed",
      targetType: "staff_user_collection",
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Staff records are unavailable because access could not be audited." }, { status: 503, headers: NO_STORE });
  }
  const staff = await db.collection("users").find({ role: { $in: ["staff", "admin"] } }, {
    projection: { firstName: 1, surname: 1, email: 1, phone: 1, role: 1, staffPermissions: 1, disabledAt: 1, createdAt: 1, lastSeenAt: 1 }
  }).sort({ createdAt: -1 }).limit(200).toArray();
  return NextResponse.json({ staff: staff.map((person) => ({
    id: person._id.toString(), firstName: person.firstName, surname: person.surname,
    email: person.email || null, phone: person.phone || null,
    staffPermissions: Array.isArray(person.staffPermissions) ? person.staffPermissions.filter((p: unknown): p is StaffPermission => STAFF_PERMISSIONS.includes(p as StaffPermission)) : [],
    suspended: Boolean(person.disabledAt), legacyAdmin: person.role === "admin", createdAt: person.createdAt || null, lastSeenAt: person.lastSeenAt || null
  })), permissions: STAFF_PERMISSIONS }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const actor = await requireSuperAdmin(true);
  if (!actor) return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readLimitedJson(request);
  if (parsed.errorStatus === 413) return NextResponse.json({ error: "Request body exceeds the 256 KiB limit." }, { status: 413 });
  const body = parsed.body as Record<string, unknown> | null;
  if (parsed.errorStatus || !body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const email = cleanEmail(body.email);
  const submittedPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = cleanPhone(submittedPhone);
  if (submittedPhone && !phone) return NextResponse.json({ error: "Enter a phone number in the exact format +233xxxxxxxxx." }, { status: 400 });
  const password = typeof body.password === "string" ? body.password : "";
  const permissions = validPermissions(body.permissions);
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";

  if (reason.length < 10) return NextResponse.json({ error: "Provide a reason of at least 10 characters for staff creation." }, { status: 400 });
  if (!firstName || !surname) return NextResponse.json({ error: "First name and surname are required." }, { status: 400 });
  if (!email && !phone) return NextResponse.json({ error: "Provide a staff email address or phone number." }, { status: 400 });
  if (password.length < 12 || password.length > 128) return NextResponse.json({ error: "Staff passwords must be 12–128 characters." }, { status: 400 });
  if (!permissions || permissions.length === 0) return NextResponse.json({ error: "Assign at least one approved staff permission." }, { status: 400 });

  const client = await getMongoClient();
  const db = await getDatabase();
  const now = new Date();
  const passwordHash = await hashPassword(password);
  const session = client.startSession();
  let createdId = "";
  let duplicate = false;
  try {
    await session.withTransaction(async () => {
      createdId = "";
      duplicate = false;
      const existing = await db.collection("users").findOne(
        { $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] },
        { session, projection: { _id: 1 } }
      );
      if (existing) {
        duplicate = true;
        return;
      }
      const result = await db.collection("users").insertOne({
        firstName, surname,
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
        passwordHash, role: "staff", staffPermissions: permissions,
        verified: false, createdBy: actor._id, createdAt: now, updatedAt: now
      }, { session });
      await db.collection("admin_audit_log").insertOne({
        actorId: actor._id, actorType: "super_admin", action: "staff_created",
        targetType: "staff_user", targetId: result.insertedId, permissions, reason,
        previousState: null,
        nextState: { role: "staff", permissions, suspended: false }, createdAt: now
      }, { session });
      createdId = result.insertedId.toString();
    });
  } finally {
    await session.endSession();
  }
  if (duplicate) return NextResponse.json({ error: "An account already exists with those contact details. Staff access must be assigned deliberately to an existing account after review." }, { status: 409 });
  if (!createdId) return NextResponse.json({ error: "Staff account creation was not confirmed." }, { status: 500 });
  return NextResponse.json({ ok: true, staff: { id: createdId, firstName, surname, email: email || null, phone: phone || null, staffPermissions: permissions, suspended: false } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const actor = await requireSuperAdmin(true);
  if (!actor) return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readLimitedJson(request);
  if (parsed.errorStatus === 413) return NextResponse.json({ error: "Request body exceeds the 256 KiB limit." }, { status: 413 });
  const body = parsed.body as Record<string, unknown> | null;
  if (parsed.errorStatus || !body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const id = typeof body.id === "string" ? body.id : "";
  const action = typeof body.action === "string" ? body.action : "";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
  if (!ObjectId.isValid(id) || !["permissions", "suspend", "restore", "reassign_legacy_admin"].includes(action)) {
    return NextResponse.json({ error: "A valid staff ID and action are required." }, { status: 400 });
  }
  if (reason.length < 10) return NextResponse.json({ error: "Provide a reason of at least 10 characters for this staff action." }, { status: 400 });
  const client = await getMongoClient();
  const db = await getDatabase();
  const targetId = new ObjectId(id);
  const now = new Date();
  const session = client.startSession();
  let outcome: "updated" | "not_found" | "conflict" | "invalid_permissions" = "conflict";
  const getOutcome = (): "updated" | "not_found" | "conflict" | "invalid_permissions" => outcome;
  let responseData: Record<string, unknown> = {};
  try {
    await session.withTransaction(async () => {
      outcome = "conflict";
      responseData = {};
      const target = await db.collection("users").findOne(
        { _id: targetId, role: { $in: ["staff", "admin"] } },
        { session, projection: { role: 1, staffPermissions: 1, disabledAt: 1 } }
      );
      if (!target) {
        outcome = "not_found";
        return;
      }

      const previousState = {
        role: target.role,
        permissions: Array.isArray(target.staffPermissions) ? target.staffPermissions.filter((p: unknown): p is StaffPermission => STAFF_PERMISSIONS.includes(p as StaffPermission)) : [],
        suspended: Boolean(target.disabledAt),
      };
      let updateResult;
      let auditAction = "";
      let permissions: StaffPermission[] | null = null;
      if (action === "reassign_legacy_admin") {
        if (target.role !== "admin") return;
        permissions = validPermissions(body.permissions);
        if (!permissions || permissions.length === 0) {
          outcome = "invalid_permissions";
          return;
        }
        updateResult = await db.collection("users").updateOne(
          { _id: targetId, role: "admin" },
          { $set: { role: "staff", staffPermissions: permissions, roleReassignedAt: now, roleReassignedBy: actor._id, updatedAt: now }, $unset: { disabledAt: "" } },
          { session }
        );
        if (updateResult.modifiedCount !== 1) return;
        await db.collection("sessions").deleteMany({ userId: targetId }, { session });
        auditAction = "legacy_admin_reassigned_to_staff";
        responseData = { role: "staff", staffPermissions: permissions };
      } else {
        if (target.role !== "staff") return;
        if (action === "permissions") {
          permissions = validPermissions(body.permissions);
          if (!permissions || permissions.length === 0) {
            outcome = "invalid_permissions";
            return;
          }
          updateResult = await db.collection("users").updateOne(
            { _id: targetId, role: "staff" },
            { $set: { staffPermissions: permissions, updatedAt: now } },
            { session }
          );
          auditAction = "staff_permissions_updated";
          responseData = { staffPermissions: permissions };
        } else if (action === "suspend") {
          updateResult = await db.collection("users").updateOne(
            { _id: targetId, role: "staff" },
            { $set: { disabledAt: now, updatedAt: now } },
            { session }
          );
          if (updateResult.modifiedCount === 1) await db.collection("sessions").deleteMany({ userId: targetId }, { session });
          auditAction = "staff_suspended";
          responseData = { suspended: true };
        } else {
          updateResult = await db.collection("users").updateOne(
            { _id: targetId, role: "staff" },
            { $unset: { disabledAt: "" }, $set: { updatedAt: now } },
            { session }
          );
          auditAction = "staff_restored";
          responseData = { suspended: false };
        }
        if (updateResult.modifiedCount !== 1) return;
      }

      const nextState = {
        role: action === "reassign_legacy_admin" ? "staff" : target.role,
        permissions: permissions ?? previousState.permissions,
        suspended: action === "suspend" ? true : action === "restore" || action === "reassign_legacy_admin" ? false : previousState.suspended,
      };
      await db.collection("admin_audit_log").insertOne({
        actorId: actor._id, actorType: "super_admin", action: auditAction,
        targetType: "staff_user", targetId, reason,
        previousState, nextState,
        ...(permissions ? { permissions } : {}), createdAt: now
      }, { session });
      outcome = "updated";
    });
  } finally {
    await session.endSession();
  }

  const finalOutcome = getOutcome();
  if (finalOutcome === "not_found") return NextResponse.json({ error: "Staff account not found." }, { status: 404 });
  if (finalOutcome === "invalid_permissions") return NextResponse.json({ error: "Assign at least one approved staff permission." }, { status: 400 });
  if (finalOutcome !== "updated") return NextResponse.json({ error: "The staff account changed or the requested action is not valid for this account." }, { status: 409 });
  return NextResponse.json({ ok: true, ...responseData }, { headers: { "Cache-Control": "no-store" } });
}
