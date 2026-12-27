const DOCUMENT_FIELDS = [
  "ghanaCardFrontKey",
  "ghanaCardBackKey",
  "passportPhotoKey",
  "ghanaCardFront",
  "ghanaCardBack",
  "passportPhoto",
  "cardFront",
  "cardBack",
];

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isOwnedPrivateDocumentKey(value, ownerId) {
  if (typeof value !== "string" || !value || value.trim() !== value) return false;
  if (!/^[a-f0-9]{24}$/i.test(ownerId)) return false;
  if (!/^[A-Za-z0-9._/-]+$/.test(value)) return false;

  const ownedPrefixes = [
    `seller-verification/${ownerId}/`,
    `business-documents/${ownerId}/`,
    `complaint-evidence/${ownerId}/`,
  ];
  if (!ownedPrefixes.some((prefix) => value.startsWith(prefix))) return false;

  const segments = value.split("/");
  return segments.every((segment) => segment && segment !== "." && segment !== "..");
}

/**
 * Collect only private seller identity/business-document objects that belong to
 * this exact account. Unscoped legacy keys are surfaced separately so the caller
 * can retain metadata and defer deletion rather than risk deleting another
 * account's document or losing the only reference to an undeleted object.
 */
export function collectPrivateSellerDocumentKeys(profile, ownerId) {
  const keys = new Set();
  const unsafeKeys = new Set();

  const addCandidate = (value) => {
    if (typeof value !== "string" || value.length === 0) return;
    if (isOwnedPrivateDocumentKey(value, ownerId)) keys.add(value);
    else unsafeKeys.add(value);
  };

  if (!isRecord(profile)) return { keys: [], unsafeKeys: [] };

  for (const field of ["ghanaCardFrontKey", "ghanaCardBackKey", "passportPhotoKey"]) {
    addCandidate(profile[field]);
  }

  if (Array.isArray(profile.businessDocumentKeys)) {
    for (const value of profile.businessDocumentKeys) addCandidate(value);
  }

  for (const containerName of ["identityDocumentKeys", "identityDocuments"]) {
    const documents = profile[containerName];
    if (!isRecord(documents)) continue;
    for (const field of DOCUMENT_FIELDS) addCandidate(documents[field]);
  }

  return {
    keys: [...keys],
    unsafeKeys: [...unsafeKeys],
  };
}

/**
 * Complaint photos are private files uploaded by the person who filed the
 * complaint. Only keys under that person's own folder are returned, so a
 * tampered record can never make account deletion remove someone else's file.
 */
export function collectComplaintEvidenceKeys(complaints, ownerId) {
  const keys = new Set();
  if (!Array.isArray(complaints)) return [];
  for (const complaint of complaints) {
    if (!isRecord(complaint) || !Array.isArray(complaint.evidenceKeys)) continue;
    for (const value of complaint.evidenceKeys) {
      if (isOwnedPrivateDocumentKey(value, ownerId) && value.startsWith(`complaint-evidence/${ownerId}/`)) keys.add(value);
    }
  }
  return [...keys];
}
