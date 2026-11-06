import { NextResponse } from "next/server";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";

export async function POST() {
  await destroySuperAdminSession();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
