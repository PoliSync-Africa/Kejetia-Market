import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function publicCreativeUrl(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 2048) return "";
  const configured = process.env.R2_PUBLIC_URL;
  if (!configured) return "";
  try {
    const base = new URL(configured);
    const candidate = new URL(value);
    if (base.protocol !== "https:" || candidate.protocol !== "https:" || candidate.origin !== base.origin) return "";
    if (candidate.search || candidate.hash || !candidate.pathname.includes("/campaigns/")) return "";
    if (!/\.(?:webp|jpg|gif|mp4|webm)$/.test(candidate.pathname)) return "";
    return candidate.toString();
  } catch { return ""; }
}

const PUBLIC_CAMPAIGN_FIELDS = {
  name: 1,
  placement: 1,
  objective: 1,
  creativeUrl: 1,
  creativeText: 1,
  destinationUrl: 1,
  startAt: 1,
  endAt: 1,
  status: 1,
  billingStatus: 1,
  _id: 1
} as const;

/**
 * Public homepage feed. Only campaigns that have passed human approval,
 * have completed payment or received an explicit audited Super Admin fee waiver, and are inside their approved flight window may render.
 * Never expose advertiser contact details, internal notes, or billing records.
 */
export async function GET() {
  try {
    const now = new Date();
    const db = await getDatabase();
    const items = await db.collection("advertising_campaigns")
      .find({
        status: { $in: ["approved", "active", "scheduled"] },
        billingStatus: { $in: ["paid", "admin_comped"] },
        pricingApprovedAt: { $exists: true, $ne: null },
        startAt: { $lte: now },
        endAt: { $gt: now },
        placement: { $in: ["top_strip", "homepage_spotlight", "sponsored_product", "category_feature", "brand_store", "festival_takeover", "deals_coupon", "dedicated_video"] }
      })
      .project(PUBLIC_CAMPAIGN_FIELDS)
      .sort({ startAt: 1, createdAt: 1 })
      .toArray();

    const campaigns = items.map((item) => ({
      id: item._id.toString(),
      name: typeof item.name === "string" ? item.name : "Sponsored campaign",
      placement: typeof item.placement === "string" ? item.placement : "",
      objective: typeof item.objective === "string" ? item.objective : "",
      creativeUrl: publicCreativeUrl(item.creativeUrl),
      creativeText: typeof item.creativeText === "string" ? item.creativeText : "",
      destinationUrl: typeof item.destinationUrl === "string" ? item.destinationUrl : "",
      startAt: item.startAt instanceof Date ? item.startAt.toISOString() : "",
      endAt: item.endAt instanceof Date ? item.endAt.toISOString() : ""
    }));

    return NextResponse.json({ campaigns }, {
      headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" }
    });
  } catch {
    return NextResponse.json({ campaigns: [] }, {
      status: 200,
      headers: { "Cache-Control": "no-store" }
    });
  }
}
