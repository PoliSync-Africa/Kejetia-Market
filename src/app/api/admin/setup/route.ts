import { NextResponse } from "next/server";
import { ensureMarketplaceIndexes } from "@/lib/marketplace";
import { ensureProductIndexes } from "@/app/api/products/indexes";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";

export async function POST() {
  // Index provisioning changes database state and must not rely on a shared
  // environment secret alone. Require an authenticated Super Admin session
  // with MFA verified within the last ten minutes.
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json(
      { error: "Super Admin access with recent MFA is required." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = await getDatabase();
    await ensureMarketplaceIndexes(db);
    await ensureProductIndexes(db);
    return NextResponse.json(
      { ok: true, message: "Marketplace indexes are ready." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    // Avoid returning database or index details to the caller.
    return NextResponse.json(
      { error: "Marketplace index setup failed." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
