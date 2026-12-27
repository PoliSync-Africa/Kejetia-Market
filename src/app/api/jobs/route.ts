import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const PAGE_SIZE = 20;

let indexesPromise: Promise<void> | null = null;
async function ensureIndexes(db: Awaited<ReturnType<typeof getDatabase>>) {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection("job_vacancies").createIndex({ status: 1, paymentStatus: 1, expiresAt: 1, publishedAt: -1 }, { name: "job_vacancies_public_discovery" }),
      db.collection("job_vacancies").createIndex({ ownerId: 1, createdAt: -1 }, { name: "job_vacancies_owner_created" })
    ]).then(() => undefined).catch(error => { indexesPromise = null; throw error; });
  }
  await indexesPromise;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const region = (url.searchParams.get("region") || "").trim().slice(0, 80);
  const employmentType = (url.searchParams.get("type") || "").trim().slice(0, 40);
  const page = Number(url.searchParams.get("page") || "1");
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000) {
    return NextResponse.json({ error: "Invalid page number." }, { status: 400, headers: NO_STORE });
  }
  const db = await getDatabase();
  await ensureIndexes(db);
  const now = new Date();
  const filter: Record<string, unknown> = {
    status: "published",
    paymentStatus: "verified",
    expiresAt: { $gt: now }
  };
  if (region) filter.location = region;
  if (employmentType) filter.employmentType = employmentType;
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    filter.$or = [{ title: pattern }, { employerName: pattern }, { description: pattern }, { location: pattern }, { skills: pattern }];
  }
  const vacancies = db.collection("job_vacancies");
  const [items, total] = await Promise.all([
    vacancies.find(filter, { projection: {
      ownerId: 0, paymentStatus: 0, paymentReference: 0, contactPreferences: 0, privateNotes: 0, applicantIds: 0, createdBy: 0, sourceDraftId: 0, createdBySuperAdminId: 0, ownerType: 0, authorizationCode: 0, customerEmail: 0, autoRenewEnabled: 0, autoRenewStatus: 0, autoRenewRequested: 0, lastAutoRenewalAt: 0, autoRenewDisabledAt: 0
    }}).sort({ publishedAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    vacancies.countDocuments(filter)
  ]);
  return NextResponse.json({
    items: items.map(item => {
      const record = item as Record<string, unknown>;
      const publicItem: Record<string, unknown> = { ...record, id: String(record._id) };
      delete publicItem._id;
      if (!["disclosed", "range"].includes(String(publicItem.salaryDisclosure))) {
        delete publicItem.salaryMin;
        delete publicItem.salaryMax;
      }
      return publicItem;
    }),
    pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE), hasNextPage: page * PAGE_SIZE < total }
  }, { headers: NO_STORE });
}
