import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { makeReference } from "@/lib/payments";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { JOBS_CAREERS_PRICING } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
function validHttpsUrl(value: string) { try { const parsed = new URL(value); return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password; } catch { return false; } }
function validEmail(value: string) { const at = value.indexOf("@"); return at > 0 && at === value.lastIndexOf("@") && value.slice(at + 1).includes(".") && !value.includes(" "); }
function validPhone(value: string) { const allowed = new Set("0123456789+(). -"); const trimmed = value.trim(); const digits = [...trimmed].filter(char => char >= "0" && char <= "9").length; return trimmed.length >= 7 && trimmed.length <= 30 && digits >= 7 && digits <= 20 && [...trimmed].every(char => allowed.has(char)); }
const SECRET = () => process.env.PAYSTACK_SECRET_KEY;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before activating a Jobs & Careers listing." }, { status: 401, headers: NO_STORE });
  if (!user.email) return NextResponse.json({ error: "A verified account email is required for Jobs & Careers payment." }, { status: 400, headers: NO_STORE });
  const secret = SECRET();
  if (!secret) return NextResponse.json({ error: "Jobs & Careers payment is not configured." }, { status: 503, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide a valid payment request." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });

  const type = parsed.value.type === "seeker_profile" ? "seeker_profile" : parsed.value.type === "hirer_package" ? "hirer_package" : null;
  if (!type) return NextResponse.json({ error: "Choose a job-seeker profile or hirer vacancy package." }, { status: 400, headers: NO_STORE });
  const profileIdText = typeof parsed.value.profileId === "string" ? parsed.value.profileId : "";
  const profileRenewal = type === "seeker_profile" && Boolean(profileIdText);
  if (profileRenewal && !ObjectId.isValid(profileIdText)) return NextResponse.json({ error: "Choose a valid job-seeker profile to renew." }, { status: 400, headers: NO_STORE });
  const vacancyRenewalIds = type === "hirer_package" && Array.isArray(parsed.value.vacancyIds)
    ? [...new Set(parsed.value.vacancyIds.filter((value): value is string => typeof value === "string"))].sort()
    : [];
  const vacancyRenewal = vacancyRenewalIds.length > 0;
  const draftIds = profileRenewal ? [] : type === "seeker_profile"
    ? [String(parsed.value.draftId || "")]
    : vacancyRenewal ? [] : Array.isArray(parsed.value.draftIds)
      ? [...new Set(parsed.value.draftIds.filter((value): value is string => typeof value === "string"))].sort() : [];
  if (type === "seeker_profile" && !profileRenewal && !ObjectId.isValid(draftIds[0])) return NextResponse.json({ error: "Save your job-seeker profile draft before continuing." }, { status: 400, headers: NO_STORE });
  if (type === "hirer_package" && !vacancyRenewal && (draftIds.length < 1 || draftIds.length > JOBS_CAREERS_PRICING.vacanciesPerPackage || draftIds.some(id => !ObjectId.isValid(id)))) {
    return NextResponse.json({ error: "Select one or two saved vacancy drafts for this package. A third vacancy requires another package." }, { status: 400, headers: NO_STORE });
  }
  if (vacancyRenewal && (vacancyRenewalIds.length > JOBS_CAREERS_PRICING.vacanciesPerPackage || vacancyRenewalIds.some(id => !ObjectId.isValid(id)))) {
    return NextResponse.json({ error: "Select one or two of your existing vacancies to renew." }, { status: 400, headers: NO_STORE });
  }
  const amountGhs = type === "seeker_profile" ? JOBS_CAREERS_PRICING.seekerProfileGhs : JOBS_CAREERS_PRICING.hirerPackageGhs;
  const db = await getDatabase();
  let drafts: Array<Record<string, any>> = [];
  if (!profileRenewal && !vacancyRenewal) {
    drafts = await db.collection("job_drafts").find({
      _id: { $in: draftIds.map(id => new ObjectId(id)) },
      ownerId: user._id,
      type: type === "seeker_profile" ? "seeker_profile" : "vacancy",
      status: "draft",
      paymentStatus: "unpaid"
    }).toArray();
    if (drafts.length !== draftIds.length) return NextResponse.json({ error: "One or more selected drafts are missing, already submitted, or belong to another account." }, { status: 409, headers: NO_STORE });
  } else if (profileRenewal) {
    const profile = await db.collection("job_seeker_profiles").findOne({ _id: new ObjectId(profileIdText), ownerId: user._id, status: { $in: ["active", "expired"] }, paymentStatus: "verified" }, { projection: { _id: 1 } });
    if (!profile) return NextResponse.json({ error: "No renewable paid job-seeker profile was found for this account." }, { status: 404, headers: NO_STORE });
  } else {
    const vacancies = await db.collection("job_vacancies").find({
      _id: { $in: vacancyRenewalIds.map(id => new ObjectId(id)) },
      ownerId: user._id,
      paymentStatus: "verified",
      status: { $in: ["published", "expired"] }
    }, { projection: { _id: 1, deadline: 1, expiresAt: 1 } }).toArray();
    if (vacancies.length !== vacancyRenewalIds.length) return NextResponse.json({ error: "One or more selected vacancies are not eligible for renewal." }, { status: 409, headers: NO_STORE });
    const renewalNow = new Date();
    if (vacancies.some(vacancy => vacancy.deadline instanceof Date && (vacancy.deadline <= renewalNow || (vacancy.expiresAt instanceof Date && vacancy.deadline <= vacancy.expiresAt)))) {
      return NextResponse.json({ error: "A vacancy with a passed or already-limiting application deadline cannot be renewed. Save a new vacancy draft with a new deadline instead." }, { status: 409, headers: NO_STORE });
    }
  }
  if (type === "seeker_profile" && !profileRenewal && (typeof drafts[0].content?.title !== "string" || drafts[0].content.title.trim().length < 2)) return NextResponse.json({ error: "Add a professional headline before activating your profile." }, { status: 400, headers: NO_STORE });
  if (type === "hirer_package" && !vacancyRenewal && drafts.some(draft => typeof draft.content?.title !== "string" || draft.content.title.trim().length < 3 || typeof draft.content?.description !== "string" || draft.content.description.trim().length < 20)) {
    return NextResponse.json({ error: "Complete each vacancy title and job description before review and payment." }, { status: 400, headers: NO_STORE });
  }
  if (type === "hirer_package" && !vacancyRenewal && drafts.some(draft => {
    const content = draft.content || {};
    const methods = Array.isArray(content.applicationMethods) ? content.applicationMethods : [];
    const hasKejetia = methods.includes("kejetia");
    const hasExternal = methods.includes("external") && typeof content.applicationUrl === "string" && validHttpsUrl(content.applicationUrl);
    const hasDirectContact = methods.includes("direct") && content.showApplicationContact === true && (Boolean(String(content.applicationEmail || "").trim()) || Boolean(String(content.applicationPhone || "").trim()));
    return !hasKejetia && !hasExternal && !hasDirectContact;
  })) return NextResponse.json({ error: "Each vacancy must provide at least one working application method. Public employer contact details require explicit consent." }, { status: 400, headers: NO_STORE });
  if (type === "hirer_package" && !vacancyRenewal && drafts.some(draft => {
    const content = draft.content || {};
    const disclosure = String(content.salaryDisclosure || "not_disclosed");
    const min = typeof content.salaryMin === "number" ? content.salaryMin : Number.NaN;
    const max = typeof content.salaryMax === "number" ? content.salaryMax : Number.NaN;
    if (disclosure === "range" && (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min)) return true;
    if (disclosure === "exact" && (!Number.isFinite(min) || min < 0)) return true;
    if (typeof content.deadline === "string" && content.deadline) {
      const value = content.deadline;
      if (value.length !== 10 || value[4] !== "-" || value[7] !== "-") return true;
      const deadline = new Date(value + "T23:59:59.999Z");
      if (!Number.isFinite(deadline.getTime()) || deadline.toISOString().slice(0, 10) !== value || deadline <= new Date()) return true;
    }
    if (content.showApplicationContact === true && Array.isArray(content.applicationMethods) && content.applicationMethods.includes("direct")) {
      const email = String(content.applicationEmail || "").trim();
      const phone = String(content.applicationPhone || "").trim();
      if (email && !validEmail(email)) return true;
      if (phone && !validPhone(phone)) return true;
      if (!email && !phone) return true;
    }
    return false;
  })) return NextResponse.json({ error: "Check salary values, future application deadline and publicly exposed contact details before payment." }, { status: 400, headers: NO_STORE });

  const payments = db.collection("job_careers_payments");
  await payments.createIndex({ reference: 1 }, { unique: true, name: "job_careers_payments_reference_unique" });
  const locks = db.collection("job_careers_checkout_locks");
  const now = new Date();
  const lockUntil = new Date(now.getTime() + 60 * 1000);
  try {
    await locks.findOneAndUpdate(
      { _id: user._id, $or: [{ leaseUntil: { $lte: now } }, { leaseUntil: { $exists: false } }] },
      { $set: { leaseUntil: lockUntil, updatedAt: now } },
      { upsert: true, returnDocument: "after" }
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "A Jobs & Careers checkout is already being started. Wait a moment and retry.", retryable: true }, { status: 409, headers: NO_STORE });
    }
    throw error;
  }

  let reference = "";
  try {
    const activePending = await payments.findOne({ userId: user._id, status: { $in: ["initializing", "initialization_unknown", "pending"] } }, { sort: { createdAt: -1 } });
    if (activePending) {
      const sameDrafts = Array.isArray(activePending.draftIds) && activePending.draftIds.length === draftIds.length && activePending.draftIds.every((id: ObjectId | string, index: number) => String(id) === draftIds[index]);
      const sameProfile = profileRenewal ? String(activePending.profileId || "") === profileIdText : !activePending.profileId;
      const storedVacancyIds = Array.isArray(activePending.vacancyIds) ? activePending.vacancyIds.map((id: ObjectId | string) => String(id)) : [];
      const sameVacancies = vacancyRenewal ? storedVacancyIds.length === vacancyRenewalIds.length && storedVacancyIds.every((id: string, index: number) => id === vacancyRenewalIds[index]) : storedVacancyIds.length === 0;
      if (activePending.type === type && sameDrafts && sameProfile && sameVacancies && typeof activePending.checkoutUrl === "string" && activePending.checkoutUrl.startsWith("https://checkout.paystack.com/")) {
        return NextResponse.json({ reference: activePending.reference, authorizationUrl: activePending.checkoutUrl, amountGhs: activePending.amountGhs, resumed: true }, { headers: NO_STORE });
      }
      return NextResponse.json({ error: "A Jobs & Careers payment is already unresolved. Resume its original checkout or verify it before starting another payment.", reference: activePending.reference }, { status: 409, headers: NO_STORE });
    }

    reference = makeReference(type === "seeker_profile" ? "jobs-seeker" : "jobs-hirer", user._id);
    await payments.insertOne({
      reference, userId: user._id, type, draftIds: draftIds.map(id => new ObjectId(id)),
      ...(profileRenewal ? { profileId: new ObjectId(profileIdText), renewal: true } : {}),
      ...(vacancyRenewal ? { vacancyIds: vacancyRenewalIds.map(id => new ObjectId(id)), renewal: true } : {}),
      amountGhs, amountSubunit: amountGhs * 100, currency: "GHS",
      provider: "paystack", status: "initializing", createdAt: now, updatedAt: now
    });
  } finally {
    await locks.deleteOne({ _id: user._id, leaseUntil: lockUntil });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  let callbackUrl = "";
  try {
    if (!appUrl) throw new Error("APP_URL_MISSING");
    const base = new URL(appUrl);
    if (process.env.NODE_ENV === "production" && base.protocol !== "https:") throw new Error("APP_URL_MUST_USE_HTTPS");
    callbackUrl = new URL("/jobs/payment/callback", base).toString();
  } catch {
    await payments.updateOne({ reference, status: "initializing" }, { $set: { status: "initialization_failed", updatedAt: new Date() } });
    return NextResponse.json({ error: "Configure APP_URL before enabling Jobs & Careers checkout." }, { status: 503, headers: NO_STORE });
  }

  let response: Response;
  let payload: { status?: boolean; message?: string; data?: { authorization_url?: string; access_code?: string; reference?: string } } | null;
  try {
    response = await fetch(getPaystackApiUrl("/transaction/initialize"), {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: user.email, amount: amountGhs * 100, currency: "GHS", reference, callback_url: callbackUrl,
        metadata: { purpose: "jobs_careers", jobsCareersType: type, draftIds, ...(profileRenewal ? { profileId: profileIdText, renewal: true } : {}), ...(vacancyRenewal ? { vacancyIds: vacancyRenewalIds, renewal: true } : {}), userId: user._id.toString(), amountGhs }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    await payments.updateOne({ reference, status: "initializing" }, { $set: { status: "initialization_unknown", updatedAt: new Date() } });
    return NextResponse.json({ error: "Paystack could not be reached. The payment reference was preserved; verify or resume it before retrying.", reference }, { status: 502, headers: NO_STORE });
  }
  const checkout = payload?.data?.authorization_url;
  if (!response.ok || payload?.status !== true || typeof checkout !== "string" || !checkout.startsWith("https://checkout.paystack.com/") || payload.data?.reference !== reference) {
    await payments.updateOne({ reference, status: "initializing" }, { $set: { status: "initialization_failed", providerMessage: String(payload?.message || "Paystack initialization failed").slice(0, 200), updatedAt: new Date() } });
    return NextResponse.json({ error: "Paystack did not return a valid checkout session. Nothing has been published." }, { status: 502, headers: NO_STORE });
  }
  await payments.updateOne({ reference, status: "initializing" }, { $set: { status: "pending", checkoutUrl: checkout, accessCode: payload.data?.access_code || null, initializedAt: new Date(), updatedAt: new Date() } });
  return NextResponse.json({ reference, authorizationUrl: checkout, amountGhs }, { headers: NO_STORE });
}
