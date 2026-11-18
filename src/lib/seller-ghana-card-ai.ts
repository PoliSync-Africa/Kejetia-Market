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
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function getResponseText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string") return record.output_text;
  if (!Array.isArray(record.output)) return "";
  for (const item of record.output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as Record<string, unknown>).content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (part && typeof part === "object" && typeof (part as Record<string, unknown>).text === "string") {
        return (part as Record<string, unknown>).text as string;
      }
    }
  }
  return "";
}

export type GhanaCardMatchResult = {
  nameMatch: boolean;
  dateOfBirthMatch: boolean;
  extractedDateOfBirth: string;
};

export async function verifyGhanaCardNameAndDob(
  frontImage: File,
  applicantFirstName: string,
  applicantSurname: string,
  applicantDateOfBirth: string,
): Promise<GhanaCardMatchResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("GHANA_CARD_AI_NOT_CONFIGURED");

  const original = Buffer.from(await frontImage.arrayBuffer());
  const normalized = await normalizeImageBuffer(original, "document");
  const imageUrl = `data:${normalized.contentType};base64,${normalized.buffer.toString("base64")}`;
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.GHANA_CARD_AI_MODEL || "gpt-4.1-mini",
      store: false,
      input: [{
        role: "user",
        content: [
          {
            type: "input_text",
            text: "Read the Ghana Card in this image for document text extraction only. Return JSON with keys readable (boolean), fullName (string), dateOfBirth (string in YYYY-MM-DD format or empty), confidence (number from 0 to 1). Do not infer obscured text. If the card text is blurry, cropped, covered, or uncertain, set readable=false and confidence below 0.7. Do not assess authenticity or infer identity from facial appearance; only transcribe the printed document text.",
          },
          { type: "input_image", image_url: imageUrl, detail: "high" },
        ],
      }],
      text: { format: { type: "json_object" } },
    }),
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  }).catch(() => {
    throw new Error("GHANA_CARD_AI_UNAVAILABLE");
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("GHANA_CARD_AI_NOT_CONFIGURED");
    throw new Error("GHANA_CARD_AI_UNAVAILABLE");
  }
  const text = getResponseText(await response.json().catch(() => null));
  let extracted: GhanaCardExtraction;
  try {
    extracted = JSON.parse(text) as GhanaCardExtraction;
  } catch {
    throw new Error("GHANA_CARD_AI_UNREADABLE");
  }

  const extractedDob = typeof extracted.dateOfBirth === "string" ? extracted.dateOfBirth.trim() : "";
  const fullName = typeof extracted.fullName === "string" ? extracted.fullName : "";
  const confidence = typeof extracted.confidence === "number" ? extracted.confidence : 0;
  if (extracted.readable !== true || confidence < 0.7 || !/^\d{4}-\d{2}-\d{2}$/.test(extractedDob) || !fullName) {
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
  };
}
