import { normalizeImageBuffer } from "@/lib/image-processing";

type GhanaCardExtraction = {
  readable: boolean;
  fullName: string;
  dateOfBirth: string;
  confidence: number;
};

function normalizeIdentityText(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9\\s]/g, " ")
    .trim()
    .split(/\\s+/)
    .filter(Boolean);
}

function getGeminiText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const candidates = (payload as Record<string, unknown>).candidates;
  if (!Array.isArray(candidates)) return "";
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const content = (candidate as Record<string, unknown>).content;
    if (!content || typeof content !== "object") continue;
    const parts = (content as Record<string, unknown>).parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (part && typeof part === "object" && typeof (part as Record<string, unknown>).text === "string") {
        return (part as Record<string, unknown>).text as string;
      }
    }
  }
  return "";
}

function getGeminiModel(): string {
  // Reuse Kejetia's existing Gemini configuration. Allow a dedicated override,
  // then the visual-search model, then the shopping assistant's model.
  const configured = process.env.GHANA_CARD_AI_MODEL?.trim()
    || process.env.GEMINI_IMAGE_MODEL?.trim()
    || process.env.GEMINI_ASSISTANT_MODEL?.trim();
  const restrictedLegacyModels = new Set(["gemini-2.5-flash", "gemini-2.5-flash-lite"]);
  return !configured || restrictedLegacyModels.has(configured) ? "gemini-3.5-flash-lite" : configured;
}

export type GhanaCardMatchResult = {
  nameMatch: boolean;
  dateOfBirthMatch: boolean;
  extractedDateOfBirth: string;
  model: string;
};

export async function verifyGhanaCardNameAndDob(
  frontImage: File,
  applicantFirstName: string,
  applicantSurname: string,
  applicantDateOfBirth: string,
): Promise<GhanaCardMatchResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GHANA_CARD_AI_NOT_CONFIGURED");

  let normalized: Awaited<ReturnType<typeof normalizeImageBuffer>>;
  try {
    const original = Buffer.from(await frontImage.arrayBuffer());
    normalized = await normalizeImageBuffer(original, "document");
  } catch {
    throw new Error("GHANA_CARD_IMAGE_INVALID");
  }

  const model = getGeminiModel();
  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              {
                text: [
                  "You are performing text extraction only for a Ghana Card uploaded by its applicant.",
                  "Read only the printed full name and date of birth. Do not identify the person by their face, judge authenticity, or guess obscured characters.",
                  "Return JSON only with keys readable (boolean), fullName (string), dateOfBirth (YYYY-MM-DD string or empty), confidence (number from 0 to 1).",
                  "Set readable=false and confidence below 0.7 if the card is blurry, cropped, glared, covered, or either field is uncertain.",
                  "Use the date exactly as printed, converting it to YYYY-MM-DD only when unambiguous."
                ].join(" ")
              },
              { inline_data: { mime_type: normalized.contentType, data: normalized.buffer.toString("base64") } }
            ]
          }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" }
        }),
        signal: AbortSignal.timeout(25_000),
        cache: "no-store"
      }
    );
  } catch {
    throw new Error("GHANA_CARD_AI_UNAVAILABLE");
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("GHANA_CARD_AI_NOT_CONFIGURED");
    if (response.status === 429) throw new Error("GHANA_CARD_AI_QUOTA");
    throw new Error("GHANA_CARD_AI_UNAVAILABLE");
  }

  const text = getGeminiText(await response.json().catch(() => null));
  let extracted: GhanaCardExtraction;
  try {
    extracted = JSON.parse(text) as GhanaCardExtraction;
  } catch {
    throw new Error("GHANA_CARD_AI_UNREADABLE");
  }

  const extractedDob = typeof extracted.dateOfBirth === "string" ? extracted.dateOfBirth.trim() : "";
  const fullName = typeof extracted.fullName === "string" ? extracted.fullName : "";
  const confidence = typeof extracted.confidence === "number" ? extracted.confidence : 0;
  if (extracted.readable !== true || confidence < 0.7 || !/^\\d{4}-\\d{2}-\\d{2}$/.test(extractedDob) || !fullName) {
    throw new Error("GHANA_CARD_AI_UNREADABLE");
  }

  const cardNameTokens = new Set(normalizeIdentityText(fullName));
  const firstNameTokens = normalizeIdentityText(applicantFirstName);
  const surnameTokens = normalizeIdentityText(applicantSurname);
  const nameMatch = firstNameTokens.length > 0 && surnameTokens.length > 0 &&
    firstNameTokens.every((token) => cardNameTokens.has(token)) &&
    surnameTokens.every((token) => cardNameTokens.has(token));

  return {
    nameMatch,
    dateOfBirthMatch: extractedDob === applicantDateOfBirth,
    extractedDateOfBirth: extractedDob,
    model
  };
}
