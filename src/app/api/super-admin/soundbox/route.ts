import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { ensureSoundboxIndexes, isSoundboxStagingEnvironment, validateSoundboxEvent } from "@/lib/super-admin-soundbox";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

function unavailable() {
  return NextResponse.json({ error: "Soundbox is available only on a configured non-main Render staging branch." }, { status: 404, headers: noStore });
}

export async function GET() {
  if (!isSoundboxStagingEnvironment()) return unavailable();
  if (!await getCurrentSuperAdmin({ requireRecentMfa: true })) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: noStore });
  try {
    const db = await getDatabase();
    await db.command({ ping: 1 });
    await ensureSoundboxIndexes(db);
    const events = await db.collection("super_admin_soundbox_test_events").find({}, { projection: { eventType: 1, result: 1, route: 1, durationMs: 1, viewport: 1, details: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(30).toArray();
    return NextResponse.json({ environment: "staging", timestamp: new Date().toISOString(), checks: { database: "reachable" }, events }, { headers: noStore });
  } catch {
    return NextResponse.json({ environment: "staging", timestamp: new Date().toISOString(), checks: { database: "unreachable" }, events: [] }, { status: 503, headers: noStore });
  }
}

export async function POST(request: Request) {
  if (!isSoundboxStagingEnvironment()) return unavailable();
  if (!await getCurrentSuperAdmin({ requireRecentMfa: true })) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: noStore });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Valid JSON is required." }, { status: 400, headers: noStore }); }
  const event = validateSoundboxEvent(body);
  if (!event) return NextResponse.json({ error: "Diagnostic event failed validation." }, { status: 400, headers: noStore });
  try {
    const db = await getDatabase();
    await ensureSoundboxIndexes(db);
    const createdAt = new Date();
    const saved = await db.collection("super_admin_soundbox_test_events").insertOne({ ...event, createdAt, source: "super-admin-staging-diagnostics", actor: "primary" });
    return NextResponse.json({ accepted: true, event: { id: saved.insertedId.toString(), ...event, createdAt: createdAt.toISOString() } }, { status: 201, headers: noStore });
  } catch {
    return NextResponse.json({ error: "Diagnostic could not be saved. No platform transaction was attempted." }, { status: 503, headers: noStore });
  }
}
