import { NextResponse } from "next/server";
import { consumeAiRateLimit } from "@/lib/ai-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_INLINE_AUDIO_BYTES = 14 * 1024 * 1024;
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com";

function geminiError(status: number) {
  if (status === 429) {
    return {
      status: 429,
      error: "Gemini's current free-tier quota is temporarily exhausted. Try again later."
    };
  }
  if (status === 401 || status === 403) {
    return {
      status: 503,
      error: "Gemini could not authorize the request. Check the GEMINI_API_KEY configured in Render."
    };
  }
  return {
    status: 502,
    error: "Gemini could not transcribe that recording. Try again or type your search."
  };
}

function extractTranscript(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const value = payload as {
    output_text?: unknown;
    steps?: Array<{
      type?: unknown;
      content?: Array<{ type?: unknown; text?: unknown }>;
    }>;
  };

  // output_text is provided by the SDK convenience property. REST responses
  // return model text inside steps[].content[].
  if (typeof value.output_text === "string" && value.output_text.trim()) {
    return value.output_text.trim().slice(0, 500);
  }

  const parts = Array.isArray(value.steps)
    ? value.steps
        .filter(step => step?.type === "model_output")
        .flatMap(step => Array.isArray(step.content) ? step.content : [])
        .filter(part => part?.type === "text" && typeof part.text === "string")
        .map(part => part.text as string)
    : [];

  return parts.join("\n").trim().slice(0, 500);
}

export async function POST(request: Request) {
  const rateLimit = await consumeAiRateLimit(request, "voice-search", 5).catch(() => null);
  if (!rateLimit) return NextResponse.json({ error: "AI service is temporarily unavailable. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!rateLimit.allowed) return NextResponse.json({ error: "You have reached the temporary request limit. Please try again later." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(rateLimit.retryAfterSeconds) } });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI voice search is not configured yet. The marketplace administrator must add GEMINI_API_KEY in Render." },
      { status: 503 }
    );
  }

  let uploadedFileName = "";

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const language = String(form.get("language") || "en");
    if (!(audio instanceof File)) {
      return NextResponse.json({ error: "Record a voice search before submitting." }, { status: 400 });
    }
    if (audio.size < 1 || audio.size > MAX_INLINE_AUDIO_BYTES) {
      return NextResponse.json({ error: "Voice recordings must be smaller than 14 MB." }, { status: 413 });
    }

    const rawMimeType = audio.type.toLowerCase().split(";")[0].trim();
    const supportedAudioTypes = new Set([
      "audio/webm", "audio/wav", "audio/mp3", "audio/mpeg", "audio/aiff",
      "audio/aac", "audio/ogg", "audio/flac", "audio/m4a", "audio/mp4",
      "audio/opus", "audio/l16", "audio/alaw", "audio/mulaw"
    ]);
    const mimeType = supportedAudioTypes.has(rawMimeType) ? rawMimeType : "";
    if (!mimeType) {
      return NextResponse.json(
        { error: "This browser produced an unsupported audio format. Please try Chrome or Edge and record again." },
        { status: 415 }
      );
    }

    const audioBytes = Buffer.from(await audio.arrayBuffer());
    const selectedLanguagePrompt = language === "tw"
      ? "Transcribe this recording verbatim in the original language. The shopper selected Asante Twi (Akan) as spoken in Ghana. Listen carefully for everyday market vocabulary and possible code-switching with Ghanaian English. Preserve Twi words and product names; do not translate into English or guess words that are not audible. Return only the transcript. Twi support may be imperfect."
      : language === "fr"
        ? "Transcribe the spoken French verbatim in French. Preserve product names, numbers and prices. Do not translate. Return only the transcript."
        : "Transcribe the spoken English verbatim in English. Preserve product names, numbers and prices. Do not translate. Return only the transcript.";

    // Gemini 3.5 Transcribe's documented REST input requires a Files API URI.
    // Upload audio first rather than sending an unsupported inline base64 field.
    const uploadStart = await fetch(`${GEMINI_API_BASE}/upload/v1beta/files`, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(audioBytes.length),
        "X-Goog-Upload-Header-Content-Type": mimeType,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ file: { display_name: "kejetia-voice-search" } })
    });

    if (!uploadStart.ok) {
      const issue = geminiError(uploadStart.status);
      return NextResponse.json({ error: issue.error }, { status: issue.status });
    }

    const uploadUrl = uploadStart.headers.get("x-goog-upload-url");
    if (!uploadUrl || !uploadUrl.startsWith(`${GEMINI_API_BASE}/`)) {
      return NextResponse.json(
        { error: "Gemini did not provide a valid audio-upload destination. Please try again." },
        { status: 502 }
      );
    }

    const uploadResponse = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "Content-Length": String(audioBytes.length),
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize"
      },
      body: audioBytes
    });

    if (!uploadResponse.ok) {
      const issue = geminiError(uploadResponse.status);
      return NextResponse.json({ error: issue.error }, { status: issue.status });
    }

    const uploadPayload = await uploadResponse.json().catch(() => null) as {
      file?: { uri?: unknown; name?: unknown };
    } | null;
    const fileUri = typeof uploadPayload?.file?.uri === "string" ? uploadPayload.file.uri : "";
    uploadedFileName = typeof uploadPayload?.file?.name === "string" ? uploadPayload.file.name : "";

    if (!fileUri) {
      return NextResponse.json(
        { error: "Gemini received the recording but did not return a file reference. Please try again." },
        { status: 502 }
      );
    }

    const model = process.env.GEMINI_TRANSCRIPTION_MODEL || "gemini-3.5-transcribe";
    const transcriptionResponse = await fetch(`${GEMINI_API_BASE}/v1beta/interactions`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        input: [
          { type: "text", text: selectedLanguagePrompt },
          { type: "audio", uri: fileUri, mime_type: mimeType }
        ],
        generation_config: {
          transcription_config: {
            mode: { type: "verbatim" },
            ...(language === "en" ? { language_codes: ["en-US"] } : language === "fr" ? { language_codes: ["fr-FR"] } : {}),
            custom_vocabulary: [
              "Kejetia Market", "market", "price", "how much", "discount", "cheap",
              "clothes", "shirt", "dress", "shoes", "phone", "charger", "bag",
              "food", "rice", "oil", "soap", "water", "Twi", "Asante Twi", "Akan",
              "yɛn", "ɛhe", "boɔ", "tɔ", "tɔn", "sika", "fɛ", "pɛ"
            ]
          }
        }
      })
    });

    if (!transcriptionResponse.ok) {
      const issue = geminiError(transcriptionResponse.status);
      return NextResponse.json({ error: issue.error }, { status: issue.status });
    }

    const payload: unknown = await transcriptionResponse.json();
    const transcript = extractTranscript(payload);
    return NextResponse.json({
      text: transcript,
      language,
      recognition: language === "tw" ? "akan-prompted-best-effort" : "gemini-multilingual-transcription"
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Voice search is temporarily unavailable. Please try again." },
      { status: 503 }
    );
  } finally {
    // Uploaded audio is temporary; delete it promptly instead of relying only
    // on the Files API's automatic expiration.
    if (uploadedFileName && /^files\/[a-z0-9-]+$/.test(uploadedFileName)) {
      await fetch(`${GEMINI_API_BASE}/v1beta/${uploadedFileName}`, {
        method: "DELETE",
        headers: { "x-goog-api-key": apiKey }
      }).catch(() => undefined);
    }
  }
}
