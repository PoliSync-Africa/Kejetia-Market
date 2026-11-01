import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_INLINE_AUDIO_BYTES = 14 * 1024 * 1024;

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI voice search is not configured yet. The marketplace administrator must add GEMINI_API_KEY in Render." }, { status: 503 });
  }

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const language = String(form.get("language") || "en");
    if (!(audio instanceof File)) return NextResponse.json({ error: "Record a voice search before submitting." }, { status: 400 });
    if (audio.size < 1 || audio.size > MAX_INLINE_AUDIO_BYTES) return NextResponse.json({ error: "Voice recordings must be smaller than 14 MB." }, { status: 413 });

    const rawMimeType = audio.type.toLowerCase().split(";")[0].trim();
    const supportedAudioTypes = new Set([
      "audio/webm", "audio/wav", "audio/mp3", "audio/mpeg", "audio/aiff",
      "audio/aac", "audio/ogg", "audio/flac", "audio/m4a", "audio/mp4",
      "audio/opus", "audio/l16", "audio/alaw", "audio/mulaw"
    ]);
    const mimeType = supportedAudioTypes.has(rawMimeType) ? rawMimeType : "";
    if (!mimeType) {
      return NextResponse.json({ error: "This browser produced an unsupported audio format. Please try Chrome or Edge and record again." }, { status: 415 });
    }

    const audioBytes = Buffer.from(await audio.arrayBuffer());
    const selectedLanguagePrompt = language === "tw"
      ? "The selected search language is Asante Twi (Akan) as spoken in Ghana. Transcribe the spoken words verbatim in their original language. Listen for ordinary shopping words, product names, numbers, prices, and common market phrases. The speaker may mix Asante Twi with Ghanaian English. Do not translate the speech to English or replace Twi words with guesses. Asante Twi is not explicitly listed in the published supported-language list, so do your best and preserve uncertainty rather than hallucinating."
      : language === "fr"
        ? "The selected search language is French. Transcribe the spoken French verbatim, preserving product names, numbers, prices and short shopping phrases. Do not translate."
        : "The selected search language is English. Transcribe the spoken English verbatim, preserving product names, numbers, prices and short shopping phrases. Do not translate.";

    const model = process.env.GEMINI_TRANSCRIPTION_MODEL || "gemini-3.5-transcribe";
    const transcriptionResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        input: [
          { type: "text", text: selectedLanguagePrompt },
          { type: "audio", data: audioBytes.toString("base64"), mime_type: mimeType }
        ],
        generation_config: {
          transcription_config: {
            mode: "verbatim",
            language_codes: language === "en" ? ["en-US"] : language === "fr" ? ["fr-FR"] : [],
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
      const status = transcriptionResponse.status;
      return NextResponse.json({
        error: status === 429
          ? "Gemini's current free-tier quota is temporarily exhausted. Try again later."
          : status === 403 || status === 401
            ? "Gemini could not authorize the request. Check the GEMINI_API_KEY configured in Render."
            : "Gemini could not transcribe that recording. Try again or type your search."
      }, { status: status === 429 ? 429 : status === 401 || status === 403 ? 503 : 502 });
    }

    const payload = await transcriptionResponse.json();
    const text = typeof payload.output_text === "string"
      ? payload.output_text.trim().slice(0, 500)
      : "";
    return NextResponse.json({
      text,
      language,
      recognition: language === "tw" ? "akan-prompted-best-effort" : "gemini-multilingual-transcription"
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Voice search is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
