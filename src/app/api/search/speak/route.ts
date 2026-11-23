import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAiRateLimit } from "@/lib/ai-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Language = "en" | "tw" | "fr";

export async function POST(request: Request) {
  const rateLimit = await consumeAiRateLimit(request, "spoken-replies", 20).catch((error: unknown) => {
    console.error("[Kejetia AI TTS] Rate-limit check failed:", error instanceof Error ? error.name : "unknown error");
    return null;
  });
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
      ? "Use a clear, natural adult Ghanaian woman’s voice with a warm, calm, friendly and composed tone. Prioritize intelligibility over dramatic expression: articulate each word cleanly, use an unhurried cadence, short natural pauses between clauses, and a steady, comfortable pitch. Avoid a heavy, booming, breathy, overly low, chirpy, theatrical or rushed delivery. For Asante Twi (Akan of the Ashanti region), use locally natural pronunciation and syllable rhythm; distinguish ɛ from e and ɔ from o, preserve the written Twi words, and avoid imposing an English or foreign accent. Read the supplied text exactly as written; do not translate, rewrite, add greetings, or insert words that are not present."
      : language === "fr"
        ? "Use a clear, natural French voice with a warm, calm, friendly and composed tone. Prioritize intelligibility over dramatic expression: articulate each word cleanly, use an unhurried cadence, short natural pauses between clauses, and a steady, comfortable pitch. Avoid a heavy, booming, breathy, overly low, chirpy, theatrical or rushed delivery. Read the supplied text verbatim; do not translate or add words."
        : "Use a clear, natural adult Ghanaian woman’s voice with a warm, calm, friendly and composed tone. Prioritize intelligibility over dramatic expression: articulate each word cleanly, use an unhurried cadence, short natural pauses between clauses, and a steady, comfortable pitch. Avoid a heavy, booming, breathy, overly low, chirpy, theatrical or rushed delivery. Read the supplied text verbatim; do not translate or add words.";

    const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
    const voice = process.env.GEMINI_TTS_VOICE || "Kore";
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
      console.error("[Kejetia AI TTS] Provider request failed:", { status, model });
      return NextResponse.json({
        error: status === 429
          ? "Kejetia AI's speech service is temporarily busy. The text response is still available."
          : status === 401 || status === 403
            ? "Kejetia AI could not start spoken replies. Please try again later."
            : "Kejetia AI could not generate audio right now. You can still read the text response."
      }, { status: status === 429 ? 429 : status === 401 || status === 403 ? 503 : 502 });
    }

    const payload = await response.json();
    // The SDK exposes output_audio as a convenience property, but raw REST responses
    // return audio blocks inside steps[].content[]. Support both response shapes.
    const outputAudio = Array.isArray(payload?.steps)
      ? payload.steps
          .filter((step: { type?: string }) => step?.type === "model_output")
          .flatMap((step: { content?: Array<{ type?: string; data?: string; mime_type?: string }> }) => Array.isArray(step?.content) ? step.content : [])
          .filter((item: { type?: string; data?: string }) => item?.type === "audio" && typeof item.data === "string" && item.data.length > 0)
          .at(-1)
      : null;
    const encodedAudio = typeof payload?.output_audio?.data === "string" && payload.output_audio.data
      ? payload.output_audio.data
      : outputAudio?.data;
    const audioMimeType = typeof payload?.output_audio?.mime_type === "string"
      ? payload.output_audio.mime_type
      : typeof outputAudio?.mime_type === "string"
        ? outputAudio.mime_type
        : "audio/wav";
    if (typeof encodedAudio !== "string" || !encodedAudio) {
      console.error("[Kejetia AI TTS] Provider response contained no audio block:", {
        model,
        hasSteps: Array.isArray(payload?.steps),
        stepTypes: Array.isArray(payload?.steps) ? payload.steps.map((step: { type?: string }) => step?.type).filter((type: unknown) => typeof type === "string").slice(0, 8) : []
      });
      return NextResponse.json({ error: "Kejetia AI returned no audio. Please use the text response." }, { status: 502 });
    }
    const audio = Buffer.from(encodedAudio, "base64");
    if (!audio.length || audio.length > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "The generated voice response was too large to play." }, { status: 502 });
    }
    return new Response(new Uint8Array(audio), {
      status: 200,
      headers: {
        "Content-Type": audioMimeType,
        "Content-Length": String(audio.length),
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    console.error("[Kejetia AI TTS] Request processing failed:", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json({ error: "Spoken replies are temporarily unavailable. You can still read the text response." }, { status: 503 });
  }
}
