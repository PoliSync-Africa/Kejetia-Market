import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ensureMarketplaceIndexes } from "@/lib/marketplace";
import { ensureProductIndexes } from "@/app/api/products/indexes";
import { getDatabase } from "@/lib/mongodb";

function matchesSetupKey(providedKey: string, configuredKey: string): boolean {
  // Hash both values to a fixed length so timingSafeEqual can compare them
  // without exposing the secret's length through a direct string comparison.
  const providedDigest = createHash("sha256").update(providedKey, "utf8").digest();
  const configuredDigest = createHash("sha256").update(configuredKey, "utf8").digest();
  return timingSafeEqual(providedDigest, configuredDigest);
}

export async function POST(request: Request) {
  const configuredKey = process.env.MARKETPLACE_SETUP_KEY;
  if (!configuredKey) return NextResponse.json({ error: "Setup key is not configured." }, { status: 503 });
  const providedKey = request.headers.get("x-marketplace-setup-key") || "";
  if (!matchesSetupKey(providedKey, configuredKey)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const db = await getDatabase();
  await ensureMarketplaceIndexes(db);
  await ensureProductIndexes(db);
  return NextResponse.json({ ok: true, message: "Marketplace indexes are ready." });
}
