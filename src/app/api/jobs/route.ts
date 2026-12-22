import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
function validHttpsUrl(value: string) { try { const parsed = new URL(value); return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password; } catch { return false; } }
function validEmail(value: string) { const at = value.indexOf("@"); return at > 0 && at === value.lastIndexOf("@") && value.slice(at + 1).includes(".") && !value.includes(" "); }
function validPhone(value: string) { const allowed = new Set("0123456789+(). -"); const trimmed = value.trim(); const digits = [...trimmed].filter(char => char >= "0" && char <= "9").length; return trimmed.length >= 7 && trimmed.length <= 30 && digits >= 7 && digits <= 20 && [...trimmed].every(char => allowed.has(char)); }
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
    expiresAt: { $gt: now },
    $and: [{ $or: [{ paymentStatus: "verified" }, { isOfficial: true, paymentStatus: "exempt" }] }]
  };
  if (region) filter.location = region;
  if (employmentType) filter.employmentType = employmentType;
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    (filter.$and as Record<string, unknown>[]).push({ $or: [{ title: pattern }, { employerName: pattern }, { description: pattern }, { location: pattern }, { skills: pattern }] });
  }
  const vacancies = db.collection("job_vacancies");
  const [items, total] = await Promise.all([
    vacancies.find(filter, { projection: {
      _id: 1, title: 1, employerName: 1, employerDescription: 1, location: 1, workplaceArrangement: 1,
      employmentType: 1, description: 1, duties: 1, skills: 1, qualifications: 1, experience: 1,
      salaryDisclosure: 1, salaryMin: 1, salaryMax: 1, benefits: 1, hours: 1, contractType: 1,
      applicationMethods: 1, applicationEmail: 1, applicationPhone: 1, applicationUrl: 1, contactExposure: 1, deadline: 1,
      publishedAt: 1, expiresAt: 1
    }}).sort({ publishedAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    vacancies.countDocuments(filter)
  ]);
  return NextResponse.json({
    items: items.map(item => {
      const methods = Array.isArray(item.applicationMethods) ? item.applicationMethods.map(String) : [];
      const publicEmail = String(item.applicationEmail || "").trim();
      const publicPhone = String(item.applicationPhone || "").trim();
      const hasPublicDirectContact = item.contactExposure === true &&
        ((Boolean(publicEmail) && validEmail(publicEmail)) || (Boolean(publicPhone) && validPhone(publicPhone)));
      const applicationDeadlinePassed = item.deadline instanceof Date && item.deadline <= now;
      const usableMethods = (applicationDeadlinePassed ? [] : methods).filter(method =>
        method === "kejetia" ||
        (method === "external" && typeof item.applicationUrl === "string" && validHttpsUrl(item.applicationUrl)) ||
        (method === "direct" && hasPublicDirectContact)
      );
      return {
        id: item._id.toString(),
        title: String(item.title || "Untitled vacancy"),
        employerName: String(item.employerName || "Employer"),
        employerDescription: String(item.employerDescription || ""),
        location: String(item.location || ""),
        workplaceArrangement: String(item.workplaceArrangement || ""),
        employmentType: String(item.employmentType || ""),
        description: String(item.description || ""),
        duties: String(item.duties || ""),
        skills: Array.isArray(item.skills) ? item.skills.filter((value: unknown) => typeof value === "string").slice(0, 50) : [],
        qualifications: String(item.qualifications || ""),
        experience: String(item.experience || ""),
        salaryDisclosure: String(item.salaryDisclosure || "not_disclosed"),
        salaryMin: item.salaryDisclosure !== "not_disclosed" && typeof item.salaryMin === "number" ? item.salaryMin : null,
        salaryMax: item.salaryDisclosure === "range" && typeof item.salaryMax === "number" ? item.salaryMax : null,
        benefits: String(item.benefits || ""),
        hours: String(item.hours || ""),
        contractType: String(item.contractType || ""),
        applicationMethods: usableMethods,
        deadline: item.deadline instanceof Date ? item.deadline.toISOString() : null,
        applicationsClosed: applicationDeadlinePassed,
        ...(usableMethods.includes("external") && typeof item.applicationUrl === "string" ? { applicationUrl: item.applicationUrl } : {}),
        ...(usableMethods.includes("direct") ? {
          ...(publicEmail && validEmail(publicEmail) ? { applicationEmail: publicEmail } : {}),
          ...(publicPhone && validPhone(publicPhone) ? { applicationPhone: publicPhone } : {})
        } : {}),
        publishedAt: item.publishedAt instanceof Date ? item.publishedAt.toISOString() : null,
        expiresAt: item.expiresAt instanceof Date ? item.expiresAt.toISOString() : null
      };
    }),
    pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE), hasNextPage: page * PAGE_SIZE < total }
  }, { headers: NO_STORE });
}
