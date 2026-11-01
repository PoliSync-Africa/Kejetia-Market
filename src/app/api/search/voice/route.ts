import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Voice search is not configured yet. The marketplace administrator must configure the AI search service." }, { status: 503 });
  }

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const language = String(form.get("language") || "en");
    if (!(audio instanceof File)) return NextResponse.json({ error: "Record a voice search before submitting." }, { status: 400 });
    if (audio.size < 1 || audio.size > 20 * 1024 * 1024) return NextResponse.json({ error: "Voice recordings must be smaller than 20 MB." }, { status: 413 });

    const transcriptionForm = new FormData();
    transcriptionForm.append("file", audio, audio.name || "voice-search.webm");
    transcriptionForm.append("model", process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-mini-transcribe");
    if (language === "en") transcriptionForm.append("language", "en");
    if (language === "fr") transcriptionForm.append("language", "fr");
    // Twi/Akan support varies by transcription model. A contextual prompt improves
    // recognition but does not guarantee perfect transcription of every dialect.
    transcriptionForm.append("prompt", language === "tw"
      ? "Transcribe the speech verbatim. The speaker may use Asante Twi (Akan) as spoken in Ghana, including everyday market vocabulary, product names, prices, phrases and code-switching with Ghanaian English. Preserve the original words; do not translate."
      : language === "fr"
        ? "Transcribe the spoken French verbatim, including product names and prices."
        : "Transcribe the spoken English verbatim, including product names and prices.");

    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: transcriptionForm
    });
    if (!response.ok) return NextResponse.json({ error: "Speech recognition could not process that recording. Try again or type your search." }, { status: 502 });
    const payload = await response.json();
    const text = typeof payload.text === "string" ? payload.text.trim().slice(0, 500) : "";
    return NextResponse.json({ text, language, recognition: language === "tw" ? "akan-prompted-best-effort" : "multilingual" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Voice search is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
