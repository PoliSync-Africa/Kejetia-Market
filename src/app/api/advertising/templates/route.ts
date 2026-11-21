import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export const DEFAULT_AD_TEMPLATES = [
  { id: "hero-sale", name: "Hero Sale", description: "High-impact flash sales, Black Friday and major offers.", enabled: true, isDefault: true, version: 1 },
  { id: "brand-spotlight", name: "Brand Spotlight", description: "Premium brand campaigns, collections and new arrivals.", enabled: true, isDefault: false, version: 1 },
  { id: "seasonal-event", name: "Seasonal & Event", description: "Seasonal campaigns and approved special events.", enabled: true, isDefault: false, version: 1 }
] as const;

export async function GET() {
  try {
    const settings = await (await getDatabase()).collection("platform_settings").findOne({ _id: "advertising_template_settings" });
    const templates = Array.isArray(settings?.templates) ? settings.templates : DEFAULT_AD_TEMPLATES;
    return NextResponse.json({ templates: templates.filter((item: { enabled?: boolean }) => item.enabled !== false), updatedAt: settings?.updatedAt || null }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ templates: DEFAULT_AD_TEMPLATES, updatedAt: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
