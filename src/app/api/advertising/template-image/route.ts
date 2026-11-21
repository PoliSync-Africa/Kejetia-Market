import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canUseAdvertiserSelfService } from "@/lib/role-permissions.mjs";
import { consumeAiRateLimit } from "@/lib/ai-rate-limit";
import { readJsonObjectLimited } from "@/lib/limited-json";
import type { Document, Filter } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const templates = new Set(["hero-sale", "brand-spotlight", "seasonal-event"]);
const mimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function isValidBase64ImageData(value: unknown, maxBytes: number): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  // Canonical Base64 must have complete 4-character groups and only valid terminal padding.
  if (value.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return false;
  const decoded = Buffer.from(value, "base64");
  return decoded.length > 0 && decoded.length <= maxBytes && decoded.toString("base64") === value;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to use the advertising studio." }, { status: 401 });
  if (!canUseAdvertiserSelfService(user.role, user.sellerStatus)) return NextResponse.json({ error: "Eligible buyer or seller access is required." }, { status: 403 });

  const parsed = await readJsonObjectLimited(request, 12 * 1024 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: parsed.kind === "too_large" ? "Image request is too large." : "Provide a valid image and template." }, { status: parsed.kind === "too_large" ? 413 : 400 });
  const body = parsed.value as Record<string, unknown>;
  const templateId = typeof body.templateId === "string" ? body.templateId : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
  if (!templates.has(templateId)) return NextResponse.json({ error: "Choose an available advertising template." }, { status: 400 });
  const templateSettings = await (await getDatabase()).collection("platform_settings").findOne(({ _id: "advertising_template_settings" } as unknown as Filter<Document>));
  const enabledTemplates = Array.isArray(templateSettings?.templates) ? templateSettings.templates : [{ id: "hero-sale", enabled: true }, { id: "brand-spotlight", enabled: true }, { id: "seasonal-event", enabled: true }];
  if (!enabledTemplates.some((item: { id?: string; enabled?: boolean }) => item.id === templateId && item.enabled !== false)) return NextResponse.json({ error: "This advertising template is disabled by the platform administrator. Choose another enabled template." }, { status: 400 });
  if (!mimeTypes.has(mimeType) || !isValidBase64ImageData(imageBase64, MAX_IMAGE_BYTES)) return NextResponse.json({ error: "Upload a valid JPEG, PNG or WebP image up to 8 MB." }, { status: 400 });

  // Fail closed: neither an exceeded limit nor a rate-limit infrastructure failure may reach Gemini.
  const rate = await consumeAiRateLimit(request, "advertising-template-image", 5).catch(() => null);
  if (!rate || !rate.allowed) {
    const retryAfterSeconds = rate?.retryAfterSeconds ?? 60;
    return NextResponse.json(
      { error: rate ? "Image regeneration limit reached. Please wait before trying again." : "Image regeneration is temporarily unavailable. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI image regeneration is not configured yet. An administrator must add GEMINI_API_KEY to the server environment." }, { status: 503 });

  const templateGuidance: Record<string, string> = {
    "hero-sale": "a dramatic, high-impact product hero image for a retail sale, clean studio lighting, energetic orange and warm golden background accents, product prominent and unobscured",
    "brand-spotlight": "a premium minimalist brand/product photograph, refined neutral studio background with subtle orange accents, balanced whitespace and realistic lighting",
    "seasonal-event": "a polished seasonal retail product photograph with elegant festive decorative accents and warm orange/gold details; avoid text and avoid assuming any specific religious holiday"
  };
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [
          { text: "Create a polished advertising-ready product photograph from the supplied image. Preserve the exact product identity, model, shape, visible branding, colors and important details. Do not invent accessories, features, labels, prices, text, logos, watermarks, claims or extra products. Keep the main product fully visible and centered with enough negative space for a designer to overlay editable text later. Style direction: " + templateGuidance[templateId] + ". Return only the image." },
          { inline_data: { mime_type: mimeType, data: imageBase64 } }
        ] }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] }
      }),
      signal: AbortSignal.timeout(60_000)
    });
    const payload = await response.json().catch(() => ({})) as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string }; text?: string }> } }>; error?: { message?: string } };
    if (!response.ok) return NextResponse.json({ error: response.status === 429 ? "Gemini is busy. Please try again shortly." : "Gemini could not regenerate this image. Try another photo." }, { status: response.status === 429 ? 429 : 502 });
    const parts = payload.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find(part => part.inlineData?.data || part.inline_data?.data);
    const data = imagePart?.inlineData?.data || imagePart?.inline_data?.data;
    const generatedMime = imagePart?.inlineData?.mimeType || imagePart?.inline_data?.mime_type || "image/png";
    if (!isValidBase64ImageData(data, MAX_IMAGE_BYTES) || !mimeTypes.has(generatedMime)) {
      return NextResponse.json({ error: "Gemini did not return a supported image within the size limit. Try another image." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ imageBase64: data, mimeType: generatedMime }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Gemini image generation timed out or could not be reached. Your original image remains available." }, { status: 502 });
  }
}
