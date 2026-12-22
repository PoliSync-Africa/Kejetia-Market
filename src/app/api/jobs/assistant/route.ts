import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAiRateLimit } from "@/lib/ai-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rate = await consumeAiRateLimit(request, "jobs-search-assistant", 12).catch(() => null);
  if (!rate) return NextResponse.json({ error: "The Jobs AI assistant is temporarily unavailable. Use job search instead." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!rate.allowed) return NextResponse.json({ error: "You have reached the temporary Jobs AI limit. Please try again later or use job search." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(rate.retryAfterSeconds) } });

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: parsed.kind === "too_large" ? "Your request is too long." : "Enter what kind of job you are looking for." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: { "Cache-Control": "no-store" } });
  const query = typeof parsed.value.query === "string" ? parsed.value.query.trim().slice(0, 600) : "";
  if (query.length < 3) return NextResponse.json({ error: "Tell us a little more about the role, skills or location you want." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "The Jobs AI assistant is not configured right now. Use normal job search." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const model = process.env.GEMINI_ASSISTANT_MODEL || "gemini-3.5-flash-lite";
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "You are Kejetia Online Mall's Jobs & Careers search assistant for Ghana. Help people express their job-search goals clearly. Do not claim that a vacancy exists, is open, pays a certain amount, or is verified unless supplied data proves it; no vacancy data is supplied. Never ask for passwords, OTPs, Ghana Card numbers, medical details or other sensitive personal information. Return only valid JSON with keys answer and searchQuery. answer: a helpful response in 1-3 short sentences, possibly asking one clarifying question. searchQuery: concise, practical keywords for searching current vacancies, maximum 100 characters; use an empty string if there are not enough details. Do not include product-shopping guidance." }] },
        contents: [{ role: "user", parts: [{ text: query }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 300, responseMimeType: "application/json" }
      })
    });
    if (!response.ok) return NextResponse.json({ error: "The Jobs AI assistant could not respond right now. Please use normal job search." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    const payload = await response.json();
    const raw = (payload?.candidates?.[0]?.content?.parts || []).map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("").trim();
    const result = JSON.parse(raw) as { answer?: unknown; searchQuery?: unknown };
    const answer = typeof result.answer === "string" ? result.answer.trim().slice(0, 1000) : "";
    const searchQuery = typeof result.searchQuery === "string" ? result.searchQuery.trim().slice(0, 100) : "";
    if (!answer) return NextResponse.json({ error: "The Jobs AI assistant returned no useful guidance. Please try normal search." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ answer, searchQuery }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The Jobs AI assistant is temporarily unavailable. Please try normal search." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
