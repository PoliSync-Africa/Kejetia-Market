export const JOBS_CAREERS_PRICING = Object.freeze({
  seekerProfileGhs: 30,
  hirerPackageGhs: 50,
  validityDays: 60,
  expiryNoticeDays: 7,
  vacanciesPerPackage: 2
});

const DAY_MS = 24 * 60 * 60 * 1000;

export function getJobExpiryDate(verifiedPaymentAt) {
  const start = verifiedPaymentAt instanceof Date ? verifiedPaymentAt : new Date(verifiedPaymentAt);
  if (!Number.isFinite(start.getTime())) throw new TypeError("A valid verified payment date is required.");
  return new Date(start.getTime() + JOBS_CAREERS_PRICING.validityDays * DAY_MS);
}

export function shouldSendExpiryNotice(expiresAt, now = new Date()) {
  const expiry = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  const current = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(expiry.getTime()) || !Number.isFinite(current.getTime())) return false;
  const remaining = expiry.getTime() - current.getTime();
  return remaining > 0 && remaining <= JOBS_CAREERS_PRICING.expiryNoticeDays * DAY_MS;
}

export function normalizeJobDraft(input, kind) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Draft content must be an object." };
  if (kind !== "seeker_profile" && kind !== "vacancy") return { ok: false, error: "Choose a valid draft type." };
  const allowed = kind === "seeker_profile"
    ? ["title", "summary", "skills", "qualifications", "experience", "education", "location", "employmentTypes", "availability", "salaryExpectation", "portfolioUrl", "cvFileId", "discoverable", "contactPreferences"]
    : ["title", "employerName", "employerDescription", "location", "workplaceArrangement", "employmentType", "description", "duties", "skills", "qualifications", "experience", "salaryMin", "salaryMax", "salaryDisclosure", "benefits", "hours", "contractType", "deadline", "applicationMethods", "applicationEmail", "applicationPhone", "applicationUrl", "showApplicationContact", "contactPreferences"];
  const result = {};
  for (const key of allowed) {
    if (Object.hasOwn(input, key)) result[key] = input[key];
  }
  for (const key of ["title", "summary", "employerName", "employerDescription", "location", "description", "duties", "qualifications", "experience", "availability", "salaryDisclosure", "hours", "contractType", "applicationEmail", "applicationPhone", "applicationUrl", "portfolioUrl"]) {
    if (typeof result[key] === "string") result[key] = result[key].trim().slice(0, key === "description" || key === "duties" || key === "summary" ? 12000 : 500);
  }
  if (typeof result.cvFileId === "string") result.cvFileId = result.cvFileId.trim().slice(0, 24);
  for (const key of ["salaryMin", "salaryMax"]) {
    const value = result[key];
    if (value === "" || value === null || value === undefined) { delete result[key]; continue; }
    const numeric = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 100000000) result[key] = Math.round(numeric * 100) / 100;
    else delete result[key];
  }
  if (kind === "vacancy") {
    if (!["not_disclosed", "range", "exact"].includes(String(result.salaryDisclosure || "not_disclosed"))) result.salaryDisclosure = "not_disclosed";
    if (result.salaryDisclosure === "not_disclosed") { delete result.salaryMin; delete result.salaryMax; }
    if (result.salaryDisclosure === "exact") delete result.salaryMax;
    if (typeof result.deadline === "string") {
      const deadline = result.deadline.trim();
      const parsedDeadline = new Date(deadline + "T23:59:59.999Z");
      if (/^\d{4}-\d{2}-\d{2}$/.test(deadline) && Number.isFinite(parsedDeadline.getTime()) && parsedDeadline.toISOString().slice(0, 10) === deadline) result.deadline = deadline;
      else delete result.deadline;
    }
    if (typeof result.applicationEmail === "string") result.applicationEmail = result.applicationEmail.trim().slice(0, 254);
    if (typeof result.applicationPhone === "string") result.applicationPhone = result.applicationPhone.trim().slice(0, 40);
  }
  if (typeof result.skills === "string") result.skills = result.skills.split(",").map(v => v.trim()).filter(Boolean).slice(0, 50);
  else if (Array.isArray(result.skills)) result.skills = result.skills.filter(v => typeof v === "string").map(v => v.trim().slice(0, 100)).filter(Boolean).slice(0, 50);
  if (typeof result.employmentTypes === "string") result.employmentTypes = result.employmentTypes.split(",").map(v => v.trim()).filter(Boolean).slice(0, 10);
  else if (Array.isArray(result.employmentTypes)) result.employmentTypes = result.employmentTypes.filter(v => typeof v === "string").map(v => v.trim().slice(0, 40)).filter(Boolean).slice(0, 10);
  if (typeof result.qualifications === "string") result.qualifications = result.qualifications.trim().slice(0, 5000);
  if (typeof result.experience === "string") result.experience = result.experience.trim().slice(0, 5000);
  if (kind === "seeker_profile" && result.discoverable !== true) result.discoverable = false;
  if (kind === "vacancy") result.showApplicationContact = result.showApplicationContact === true;
  if (kind === "vacancy") {
    if (Array.isArray(result.applicationMethods)) result.applicationMethods = [...new Set(result.applicationMethods.filter(v => ["kejetia", "direct", "external"].includes(v)))];
    if (typeof result.applicationMethods === "string") result.applicationMethods = [result.applicationMethods].filter(v => ["kejetia", "direct", "external"].includes(v));
  }
  return { ok: true, value: result };
}

export function canPublishVacancy(vacancy, payment) {
  return Boolean(
    vacancy && vacancy.status === "draft" &&
    payment && payment.status === "verified" &&
    payment.amountSubunit === JOBS_CAREERS_PRICING.hirerPackageGhs * 100 &&
    payment.currency === "GHS" &&
    payment.userId && vacancy.ownerId &&
    String(payment.userId) === String(vacancy.ownerId)
  );
}
