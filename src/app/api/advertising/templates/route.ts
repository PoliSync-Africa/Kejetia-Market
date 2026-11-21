import { NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { DEFAULT_AD_TEMPLATES } from "@/lib/advertising-templates";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await (await getDatabase()).collection("platform_settings").findOne(({ _id: "advertising_template_settings" } as unknown as Filter<Document>));
    const templates = Array.isArray(settings?.templates) ? settings.templates : DEFAULT_AD_TEMPLATES;
    return NextResponse.json({ templates: templates.filter((item: { enabled?: boolean }) => item.enabled !== false), updatedAt: settings?.updatedAt || null }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ templates: [], updatedAt: null, error: "Template settings are temporarily unavailable." }, { headers: { "Cache-Control": "no-store" }, status: 503 });
  }
}
