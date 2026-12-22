import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { makeReference } from "@/lib/payments";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { JOBS_CAREERS_PRICING, getJobExpiryDate } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const SECRET = () => process.env.PAYSTACK_SECRET_KEY;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before activating a Jobs & Careers listing." }, { status: 401, headers: NO_STORE });
  if (!user.email || user.verified !== true) return NextResponse.json({ error: "A verified account email is required to publish a Jobs & Careers listing." }, { status: 400, headers: NO_STORE });
  const secret = SECRET();
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide a valid payment request." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });

  const type = parsed.value.type === "seeker_profile" ? "seeker_profile" : parsed.value.type === "hirer_package" ? "hirer_package" : null;
  const autoRenewRequested = parsed.value.autoRenew === true;
  if (!type) return NextResponse.json({ error: "Choose a job-seeker profile or hirer vacancy package." }, { status: 400, headers: NO_STORE });
  const draftIds = type === "seeker_profile"
    ? [String(parsed.value.draftId || "")]
    : Array.isArray(parsed.value.draftIds) ? [...new Set(parsed.value.draftIds.filter((value): value is string => typeof value === "string"))] : [];
  if (type === "seeker_profile" && !ObjectId.isValid(draftIds[0])) return NextResponse.json({ error: "Save your job-seeker profile draft before continuing." }, { status: 400, headers: NO_STORE });
  if (type === "hirer_package" && (draftIds.length < 1 || draftIds.length > JOBS_CAREERS_PRICING.vacanciesPerPackage || draftIds.some(id => !ObjectId.isValid(id)))) {
    return NextResponse.json({ error: "Select one or two saved vacancy drafts for this package. A third vacancy requires another package." }, { status: 400, headers: NO_STORE });
  }
  const amountGhs = type === "seeker_profile" ? JOBS_CAREERS_PRICING.seekerProfileGhs : JOBS_CAREERS_PRICING.hirerPackageGhs;
  const db = await getDatabase();
  const drafts = await db.collection("job_drafts").find({
    _id: { $in: draftIds.map(id => new ObjectId(id)) },
    ownerId: user._id,
    type: type === "seeker_profile" ? "seeker_profile" : "vacancy",
    status: "draft",
    paymentStatus: "unpaid"
  }).toArray();
  if (drafts.length !== draftIds.length) return NextResponse.json({ error: "One or more selected drafts are missing, already submitted, or belong to another account." }, { status: 409, headers: NO_STORE });
  if (type === "seeker_profile" && !(typeof drafts[0].content?.title === "string" && drafts[0].content.title.trim().length >= 2)) return NextResponse.json({ error: "Add a professional headline before activating your profile." }, { status: 400, headers: NO_STORE });
  if (type === "hirer_package" && drafts.some(draft => typeof draft.content?.title !== "string" || draft.content.title.trim().length < 3 || typeof draft.content?.description !== "string" || draft.content.description.trim().length < 20)) {
    return NextResponse.json({ error: "Complete each vacancy title and job description before review and payment." }, { status: 400, headers: NO_STORE });
  }
  if (type === "hirer_package") {
    for (const draft of drafts) {
      const content = draft.content || {};
      const methods = Array.isArray(content.applicationMethods) ? content.applicationMethods : [];
      if (!methods.length || methods.some((method: unknown) => !["kejetia", "direct", "external"].includes(String(method)))) {
        return NextResponse.json({ error: "Choose at least one valid application method for every vacancy." }, { status: 400, headers: NO_STORE });
      }
      if (methods.includes("direct") && !(typeof content.applicationEmail === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(content.applicationEmail.trim())) && !(typeof content.applicationPhone === "string" && content.applicationPhone.trim().length >= 7)) {
        return NextResponse.json({ error: "Add a valid application email or phone number for direct applications." }, { status: 400, headers: NO_STORE });
      }
      if (methods.includes("external")) {
        let validHttpsUrl = false;
        try { validHttpsUrl = typeof content.applicationUrl === "string" && new URL(content.applicationUrl.trim()).protocol === "https:"; }
        catch { validHttpsUrl = false; }
        if (!validHttpsUrl) {
          return NextResponse.json({ error: "Add a secure HTTPS application URL for external applications." }, { status: 400, headers: NO_STORE });
        }
      }
    }
  }

  // Jobs & Careers is free until further notice. Publish the authenticated
  // owner's validated saved drafts directly; never create a zero-value checkout.
  if (!JOBS_CAREERS_PRICING.feesEnabled) {
    const now = new Date();
    const expiresAt = getJobExpiryDate(now);
    const reference = makeReference("jobs-free", user._id);
    if (type === "seeker_profile") {
      const draft = drafts[0];
      await db.collection("job_seeker_profiles").updateOne(
        { ownerId: user._id },
        { $set: {
          ownerId: user._id, profile: draft.content, status: "active", paymentStatus: "verified",
          paymentReference: reference, feeWaived: true, activatedAt: now, expiresAt,
          discoverable: draft.content?.discoverable === true, autoRenewEnabled: false,
          autoRenewStatus: "manual", authorizationCode: null, customerEmail: null, updatedAt: now
        }, $setOnInsert: { createdAt: now } }, { upsert: true }
      );
    } else {
      for (const draft of drafts) {
        const content = draft.content || {};
        const methods = Array.isArray(content.applicationMethods) ? content.applicationMethods : [];
        const title = String(content.title || "").trim().slice(0, 160);
        const description = String(content.description || "").trim().slice(0, 12000);
        const listingNow = new Date();
        await db.collection("job_vacancies").updateOne(
          { sourceDraftId: draft._id },
          { $setOnInsert: {
            ownerId: user._id, sourceDraftId: draft._id, title,
            employerName: String(content.employerName || "").trim().slice(0, 160),
            employerDescription: String(content.employerDescription || "").trim().slice(0, 2000),
            location: String(content.location || "").trim().slice(0, 100),
            workplaceArrangement: ["on-site", "hybrid", "remote"].includes(String(content.workplaceArrangement)) ? content.workplaceArrangement : "on-site",
            employmentType: ["full-time", "part-time", "contract", "temporary", "internship", "volunteer"].includes(String(content.employmentType)) ? content.employmentType : "full-time",
            description, duties: String(content.duties || "").trim().slice(0, 12000),
            skills: Array.isArray(content.skills) ? content.skills.slice(0, 50) : [],
            qualifications: String(content.qualifications || "").trim().slice(0, 5000),
            experience: String(content.experience || "").trim().slice(0, 5000),
            salaryDisclosure: ["disclosed", "range", "not_disclosed"].includes(String(content.salaryDisclosure)) ? content.salaryDisclosure : "not_disclosed",
            ...(Number.isFinite(Number(content.salaryMin)) && content.salaryMin !== "" ? { salaryMin: Number(content.salaryMin) } : {}),
            ...(Number.isFinite(Number(content.salaryMax)) && content.salaryMax !== "" ? { salaryMax: Number(content.salaryMax) } : {}),
            applicationMethods: [...new Set(methods.filter((method: unknown) => ["kejetia", "direct", "external"].includes(String(method))))],
            applicationEmail: methods.includes("direct") ? String(content.applicationEmail || "").trim().slice(0, 254) : "",
            applicationPhone: methods.includes("direct") ? String(content.applicationPhone || "").trim().slice(0, 40) : "",
            applicationUrl: methods.includes("external") ? String(content.applicationUrl || "").trim().slice(0, 1000) : "",
            status: "published", paymentStatus: "verified", paymentReference: reference, feeWaived: true,
            publishedAt: listingNow, activatedAt: now, expiresAt,
            autoRenewEnabled: false, autoRenewStatus: "manual", authorizationCode: null, customerEmail: null,
            createdAt: listingNow, updatedAt: listingNow
          } }, { upsert: true }
        );
      }
    }
    await db.collection("job_drafts").updateMany(
      { _id: { $in: drafts.map(draft => draft._id) }, ownerId: user._id, status: "draft", paymentStatus: "unpaid" },
      { $set: { status: "submitted", paymentStatus: "verified", paymentReference: reference, feeWaived: true, submittedAt: now, updatedAt: now } }
    );
    await db.collection("notifications").insertOne({
      recipientId: user._id, type: type === "seeker_profile" ? "jobs_careers_free_profile_published" : "jobs_careers_free_vacancy_published",
      title: type === "seeker_profile" ? "Job-seeker profile published for free" : "Vacancy published for free",
      message: type === "seeker_profile" ? "Your job-seeker profile is live for 60 days. Jobs & Careers posting is free until further notice." : `${drafts.length} vacancy ${drafts.length === 1 ? "has" : "have"} been published for 60 days at no charge. Jobs & Careers posting is free until further notice.`,
      read: false, createdAt: now, metadata: { paymentReference: reference, type, count: drafts.length, feeWaived: true }
    });
    return NextResponse.json({ free: true, published: true, reference, expiresAt: expiresAt.toISOString(), message: type === "seeker_profile" ? "Your profile is published for free." : "Your vacancy is published for free." }, { headers: NO_STORE });
  }

  if (!secret) return NextResponse.json({ error: "Jobs & Careers payment is not configured." }, { status: 503, headers: NO_STORE });

  const payments = db.collection("job_careers_payments");
  await payments.createIndex({ reference: 1 }, { unique: true, name: "job_careers_payment_reference_unique" });
  const activePending = await payments.findOne({ userId: user._id, status: { $in: ["initializing", "initialization_unknown", "pending", "manual_review"] } }, { sort: { createdAt: -1 } });
  if (activePending) {
    const sameDrafts = Array.isArray(activePending.draftIds) && activePending.draftIds.length === draftIds.length && activePending.draftIds.every((id: ObjectId | string, index: number) => String(id) === draftIds[index]);
    if (["initializing", "initialization_unknown", "pending"].includes(String(activePending.status)) && activePending.type === type && sameDrafts && typeof activePending.checkoutUrl === "string" && activePending.checkoutUrl.startsWith("https://checkout.paystack.com/")) {
      return NextResponse.json({ reference: activePending.reference, authorizationUrl: activePending.checkoutUrl, amountGhs: activePending.amountGhs, resumed: true }, { headers: NO_STORE });
    }
    return NextResponse.json({ error: "A Jobs & Careers payment is already unresolved. Resume its original checkout or verify it before starting another payment.", reference: activePending.reference }, { status: 409, headers: NO_STORE });
  }

  const reference = makeReference(type === "seeker_profile" ? "jobs-seeker" : "jobs-hirer", user._id);
  const now = new Date();
  await payments.insertOne({
    reference, userId: user._id, customerEmail: user.email.trim().toLowerCase(), type, autoRenewRequested, autoRenewEnabled: false, draftIds: draftIds.map(id => new ObjectId(id)),
    amountGhs, amountSubunit: amountGhs * 100, currency: "GHS",
    provider: "paystack", status: "initializing", createdAt: now, updatedAt: now
  });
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
        metadata: { purpose: "jobs_careers", jobsCareersType: type, draftIds, userId: user._id.toString(), amountGhs }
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
