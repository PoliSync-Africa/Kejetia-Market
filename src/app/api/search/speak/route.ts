import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAiRateLimit } from "@/lib/ai-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Language = "en" | "tw" | "fr";

export async function POST(request: Request) {
  const rateLimit = await consumeAiRateLimit(request, "spoken-replies", 20).catch(() => null);
  if (!rateLimit) return NextResponse.json({ error: "AI service is temporarily unavailable. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!rateLimit.allowed) return NextResponse.json({ error: "You have reached the temporary request limit. Please try again later." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(rateLimit.retryAfterSeconds) } });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Spoken replies are not configured yet. Add GEMINI_API_KEY in Render." }, { status: 503 });
  }

  try {
    const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
    if (parsedBody.kind === "too_large") {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    if (parsedBody.kind !== "ok") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const body = parsedBody.value;
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 1400) : "";
    const language = (typeof body.language === "string" && ["en", "tw", "fr"].includes(body.language) ? body.language : "en") as Language;
    if (text.length < 1) return NextResponse.json({ error: "There is no response text to speak." }, { status: 400 });

    const style = language === "tw"
      ? "Use a natural-sounding adult Ghanaian woman’s voice with a soft, warm, tender, gently romantic and reassuring tone, like a calm caring person speaking close by. Speak slowly and deliberately at about 0.8x normal conversational speed, with a lower-mid, relaxed pitch, smooth connected phrasing, clear articulation, and gentle pauses between thoughts. Do not rush, raise the pitch, sound bright or chirpy, use a fast cadence, or exaggerate the romance. For Asante Twi (Akan of the Ashanti region), prioritize natural local pronunciation and syllable rhythm; distinguish ɛ from e and ɔ from o, preserve the written Twi words, and avoid imposing an English or foreign accent. Read the supplied text exactly as written; do not translate, rewrite, add greetings, or insert words that are not present."
      : language === "fr"
        ? "Use a soft, warm, tender, gently romantic and reassuring French voice. Speak slowly and deliberately at about 0.8x normal conversational speed, with a lower-mid relaxed pitch, clear articulation, and gentle pauses. Do not rush, sound chirpy, or exaggerate the romance. Read the supplied text verbatim; do not translate or add words."
        : "Use a natural-sounding adult Ghanaian woman’s voice with a soft, warm, tender, gently romantic and reassuring tone, like a calm caring person speaking close by. Speak slowly and deliberately at about 0.8x normal conversational speed, with a lower-mid, relaxed pitch, smooth phrasing, clear articulation, and gentle pauses between thoughts. Do not rush, raise the pitch, sound bright or chirpy, or exaggerate the romance. Read the supplied text verbatim; do not translate or add words.";

    const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
    const voice = process.env.GEMINI_TTS_VOICE || "Sulafat";
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        input: [{
          type: "user_input",
          content: [{
            type: "text",
            text,
            annotations: [{ type: "speech_metadata", style }]
          }]
        }],
        response_format: { type: "audio" },
        generation_config: { speech_config: [{ voice }] }
      })
    });

    if (!response.ok) {
      const status = response.status;
      return NextResponse.json({
        error: status === 429
          ? "Kejetia AI's speech service is temporarily busy. The text response is still available."
          : status === 401 || status === 403
            ? "Kejetia AI could not start spoken replies. Please try again later."
            : "Kejetia AI could not generate audio right now. You can still read the text response."
      }, { status: status === 429 ? 429 : status === 401 || status === 403 ? 503 : 502 });
    }

    const payload = await response.json();
    const encodedAudio = payload?.output_audio?.data;
    if (typeof encodedAudio !== "string" || !encodedAudio) {
      return NextResponse.json({ error: "Kejetia AI returned no audio. Please use the text response." }, { status: 502 });
    }
    const audio = Buffer.from(encodedAudio, "base64");
    if (!audio.length || audio.length > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "The generated voice response was too large to play." }, { status: 502 });
    }
    return new Response(new Uint8Array(audio), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": String(audio.length),
        "Cache-Control": "no-store"
      }
    });
  } catch {
    return NextResponse.json({ error: "Spoken replies are temporarily unavailable. You can still read the text response." }, { status: 503 });
  }
}
