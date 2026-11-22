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
      ? "Transcribe verbatim in the original language: Asante Twi (Ashanti-region Akan) and natural Ghanaian English code-switching where present. Be careful with Twi vowel letters ɛ and ɔ, consonant distinctions, word boundaries, common particles, names, and each word's syllable sequence. Preserve the actual Twi words, tone-marked letters where supported (ɛ, ɔ), names, brands, quantities, and prices. Preserve what was spoken rather than normalizing Twi into English spelling or pronunciation. Do not translate, paraphrase, silently correct grammar, or replace unfamiliar Twi with guessed English words. Use surrounding context only to resolve clearly audible words. If a short section is unintelligible, omit only that section rather than inventing a sentence. Return only the transcript."
      : language === "fr"
        ? "Transcribe the spoken French verbatim in French. Preserve product names, numbers and prices. Do not translate. Return only the transcript."
        : "Transcribe the spoken English verbatim in English. Preserve product names, numbers and prices. Do not translate. Return only the transcript.";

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
    const response = await fetch(`${GEMINI_API_BASE}/v1beta/interactions`, {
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
              "Kejetia Market", "market", "price", "discount", "cheap", "clothes",
              "shirt", "dress", "shoes", "phone", "charger", "bag", "food", "rice",
              "oil", "soap", "water", "Twi", "Asante Twi", "Akan", "Ashanti",
              "akwaaba", "medaase", "maakye", "maaha", "maadwo", "ɛte sɛn",
              "yɛn", "ɛhe", "boɔ", "tɔ", "tɔn", "sika", "fɛ", "pɛ", "wopɛ",
              "mepɛ", "yɛ", "wɔ", "ɔyɛ", "ɛyɛ", "dɛn", "ɛnɛ", "kyɛ", "yɛbɛyɛ dɛn", "wo ho te sɛn", "mepa wo kyɛw", "ɛhe na", "mete ase", "mente ase", "ka bio", "kasa brɛoo", "ma me boɔ", "ɛwɔ hɔ", "meda wo ase"
            ]
          }
        }
      })
    });

    if (!response.ok) {
      const issue = geminiError(response.status);
      return NextResponse.json({ error: issue.error }, { status: issue.status });
    }

    const payload: unknown = await response.json();
    const transcript = extractTranscript(payload);
    return NextResponse.json({
      text: transcript,
      language,
      recognition: language === "tw" ? "asante-twi-contextual-verbatim-best-effort" : "gemini-multilingual-transcription"
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Voice search is temporarily unavailable. Please try again." },
      { status: 503 }
    );
  } finally {
    if (uploadedFileName && /^files\/[a-z0-9-]+$/.test(uploadedFileName)) {
      await fetch(`${GEMINI_API_BASE}/v1beta/${uploadedFileName}`, {
        method: "DELETE",
        headers: { "x-goog-api-key": apiKey }
      }).catch(() => undefined);
    }
  }
}
