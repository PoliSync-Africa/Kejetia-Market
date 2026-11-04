import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";

export async function POST() {
  await destroySession();
  await destroySuperAdminSession();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
