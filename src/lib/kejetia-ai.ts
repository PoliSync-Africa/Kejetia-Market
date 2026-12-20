/**
 * Kejetia AI Assist: one server-side door to the writing assistant. Screens and
 * messages only ever say "Kejetia AI Assist"; the provider is never named to users.
 */
export type KejetiaAiFailure = "not_configured" | "busy" | "unavailable" | "unusable";

export class KejetiaAiError extends Error {
  constructor(public readonly code: KejetiaAiFailure) {
    super(code);
    this.name = "KejetiaAiError";
  }
}

/** What to tell the user when the assistant cannot help. Their own text is never lost. */
export function kejetiaAiFailureMessage(code: KejetiaAiFailure): { error: string; status: number } {
  if (code === "busy") return { error: "Kejetia AI Assist is busy right now. Try again shortly or continue by hand.", status: 429 };
  if (code === "unusable") return { error: "Kejetia AI Assist could not prepare a usable draft. Try again with a little more detail or continue by hand.", status: 502 };
  return { error: "Kejetia AI Assist is not available right now. You can continue by hand; nothing was changed.", status: 503 };
}

/** Ask the assistant for a JSON answer. Throws KejetiaAiError; never returns partial text. */
export async function askKejetiaAi(prompt: string, options: { maxOutputTokens?: number; temperature?: number } = {}): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new KejetiaAiError("not_configured");
  const model = process.env.GEMINI_ASSISTANT_MODEL || "gemini-3.5-flash-lite";
  let response: Response;
  try {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: options.temperature ?? 0.4, maxOutputTokens: options.maxOutputTokens ?? 900, responseMimeType: "application/json" }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(18000)
    });
  } catch {
    throw new KejetiaAiError("unavailable");
  }
  if (!response.ok) throw new KejetiaAiError(response.status === 429 ? "busy" : "unavailable");
  const payload = await response.json().catch(() => null) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> } | null;
  const raw = (payload?.candidates?.[0]?.content?.parts || []).map(part => typeof part.text === "string" ? part.text : "").join("\n").trim();
  if (!raw) throw new KejetiaAiError("unusable");
  try { return JSON.parse(raw); } catch { throw new KejetiaAiError("unusable"); }
}
