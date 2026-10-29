import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDatabase();
    const now = new Date();
    const items = await db.collection("advertising_campaigns")
      .find({
        placement: "top_strip",
        status: { $in: ["approved", "active"] },
        billingStatus: { $in: ["paid", "configured"] },
        startAt: { $lte: now },
        endAt: { $gt: now }
      })
      .project({ name: 1, businessName: 1, creativeUrl: 1, creativeText: 1, destinationUrl: 1, startAt: 1, endAt: 1 })
      .sort({ updatedAt: -1 })
      .limit(12)
      .toArray();
    return NextResponse.json({ items: items.map(item => ({
      name: item.name,
      businessName: item.businessName || "Verified advertiser",
      creativeUrl: item.creativeUrl || "",
      creativeText: item.creativeText || "",
      destinationUrl: item.destinationUrl || "/advertise"
    })) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
