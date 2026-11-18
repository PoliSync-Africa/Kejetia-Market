import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";

export const dynamic = "force-dynamic";

const GHANA_REGIONS = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];
const ADDRESS_FIELDS = ["fullName","phone","addressLine1","addressLine2","city","region","country"] as const;
type DeliveryAddress = Record<(typeof ADDRESS_FIELDS)[number], string>;

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function noStore(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" } });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return noStore({ error: "Authentication required." }, 401);
  const db = await getDatabase();
  const record = await db.collection("users").findOne({ _id: user._id }, { projection: { deliveryAddress: 1 } });
  const saved = record?.deliveryAddress;
  if (!saved || typeof saved !== "object") return noStore({ address: null });
  const address = Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, clean(saved[field], field === "addressLine1" || field === "addressLine2" ? 200 : field === "fullName" ? 120 : field === "phone" ? 40 : 80)]));
  return noStore({ address });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return noStore({ error: "Authentication required." }, 401);
  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") return noStore({ error: "Request body is too large." }, 413);
  if (parsedBody.kind !== "ok") return noStore({ error: "Valid delivery information is required." }, 400);
  const body = parsedBody.value;
  const address: DeliveryAddress = {
    fullName: clean(body.fullName, 120),
    phone: normalizeGhanaMobilePhone(body.phone) || "",
    addressLine1: clean(body.addressLine1, 200),
    addressLine2: clean(body.addressLine2, 200),
    city: clean(body.city, 80),
    region: clean(body.region, 80),
    country: "Ghana"
  };
  if (typeof body.phone !== "string" || !address.phone) return noStore({ error: "Enter a mobile number exactly in this format: +23354 followed by seven digits (for example +233541234567)." }, 400);
  if (!address.fullName || !address.phone || !address.addressLine1 || !address.city || !address.region) {
    return noStore({ error: "Enter your name, phone, street address, town or city, and region." }, 400);
  }
  if (!GHANA_REGIONS.some((region) => region.toLowerCase() === address.region.toLowerCase())) {
    return noStore({ error: "Select one of Ghana’s 16 regions." }, 400);
  }
  address.region = GHANA_REGIONS.find((region) => region.toLowerCase() === address.region.toLowerCase())!;
  const db = await getDatabase();
  await db.collection("users").updateOne({ _id: user._id }, { $set: { deliveryAddress: address, updatedAt: new Date() } });
  return noStore({ address });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return noStore({ error: "Authentication required." }, 401);
  const db = await getDatabase();
  await db.collection("users").updateOne({ _id: user._id }, { $unset: { deliveryAddress: "" }, $set: { updatedAt: new Date() } });
  return noStore({ success: true });
}