import { NextResponse } from "next/server";
import { ensureMarketplaceIndexes } from "@/lib/marketplace";
import { ensureProductIndexes } from "@/app/api/products/indexes";
import { getDatabase } from "@/lib/mongodb";

export async function POST(request: Request) {
  const configuredKey = process.env.MARKETPLACE_SETUP_KEY;
  if (!configuredKey) return NextResponse.json({ error: "Setup key is not configured." }, { status: 503 });
  const providedKey = request.headers.get("x-marketplace-setup-key") || "";
  if (providedKey !== configuredKey) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const db = await getDatabase();
  await ensureMarketplaceIndexes(db);
  await ensureProductIndexes(db);
  return NextResponse.json({ ok: true, message: "Marketplace indexes are ready." });
}
