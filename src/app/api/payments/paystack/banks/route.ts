import { NextResponse } from "next/server";
import { getPaystackGhanaBanks } from "@/lib/paystack-banks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const banks = await getPaystackGhanaBanks();
    return NextResponse.json({ banks }, { headers: { "Cache-Control": "private, max-age=300, stale-while-revalidate=60" } });
  } catch {
    return NextResponse.json(
      { error: "The live Ghana bank list is temporarily unavailable. Try again, or choose another payout method." },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } }
    );
  }
}
