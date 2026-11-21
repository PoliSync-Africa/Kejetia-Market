import { NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { DEFAULT_AD_TEMPLATES } from "@/lib/advertising-templates";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function adminSession() {
  return getCurrentSuperAdmin({ requireRecentMfa: true });
}

export async function GET() {
  const admin = await adminSession();
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const saved = await db.collection("platform_settings").findOne(({ _id: "advertising_template_settings" } as unknown as Filter<Document>));
  return NextResponse.json({ templates: Array.isArray(saved?.templates) ? saved.templates : DEFAULT_AD_TEMPLATES, updatedAt: saved?.updatedAt || null }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await adminSession();
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 12 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide valid template settings." }, { status: 400 });
  const body = parsed.value as Record<string, unknown>;
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
  if (reason.length < 10) return NextResponse.json({ error: "Provide an audit reason of at least 10 characters." }, { status: 400 });
  if (!Array.isArray(body.templates) || body.templates.length !== DEFAULT_AD_TEMPLATES.length) return NextResponse.json({ error: "All three approved template records must be included." }, { status: 400 });

  const findKnown = (id: unknown) => DEFAULT_AD_TEMPLATES.find(template => template.id === id);
  const templates = body.templates.map((candidate: unknown) => {
    if (!candidate || typeof candidate !== "object") return null;
    const item = candidate as Record<string, unknown>;
    const base = findKnown(item.id);
    if (!base || typeof item.enabled !== "boolean" || typeof item.isDefault !== "boolean") return null;
    return { ...base, enabled: item.enabled, isDefault: item.isDefault };
  });
  if (templates.some(item => !item)) return NextResponse.json({ error: "Template identifiers and enabled/default values are invalid." }, { status: 400 });
  const cleanTemplates = templates as Array<{ id: string; name: string; description: string; enabled: boolean; isDefault: boolean; version: number }>;
  if (cleanTemplates.filter(item => item.isDefault).length !== 1) return NextResponse.json({ error: "Choose exactly one default template." }, { status: 400 });
  if (cleanTemplates.some(item => item.isDefault && !item.enabled)) return NextResponse.json({ error: "The default template must be enabled." }, { status: 400 });

  const now = new Date();
  const db = await getDatabase();
  await db.collection("platform_settings").updateOne(
    ({ _id: "advertising_template_settings" } as unknown as Filter<Document>),
    { $set: { templates: cleanTemplates, updatedAt: now, updatedBy: admin._id } },
    { upsert: true }
  );
  await db.collection("admin_audit_logs").insertOne({
    action: "advertising_templates_updated",
    actorId: admin._id,
    actorRole: "super_admin",
    reason,
    targetId: "advertising_template_settings",
    details: { templates: cleanTemplates.map(({ id, enabled, isDefault }) => ({ id, enabled, isDefault })) },
    createdAt: now
  });
  return NextResponse.json({ ok: true, templates: cleanTemplates, updatedAt: now }, { headers: { "Cache-Control": "no-store" } });
}
