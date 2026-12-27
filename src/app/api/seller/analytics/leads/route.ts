import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { getVendorListingLeads } from "@/lib/vendor-listing-analytics";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (user.role === "staff" || user.sellerStatus === "suspended") {
    return NextResponse.json({ error: "Analytics access is not available for this account." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const sellerId = user._id.toString();
  const sellerIds = ObjectId.isValid(sellerId) ? [sellerId, new ObjectId(sellerId)] : [sellerId];
  const db = await getDatabase();
  const leads = await getVendorListingLeads(db, sellerId, sellerIds);
  return NextResponse.json({ leads }, { headers: { "Cache-Control": "no-store" } });
}
