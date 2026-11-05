export type LimitedJsonResult =
  | { kind: "ok"; value: unknown }
  | { kind: "too_large" }
  | { kind: "invalid" };

/**
 * Read and parse a JSON request without buffering an unbounded body.
 * Content-Length is an early rejection hint only; streaming byte counting
 * enforces the limit when the header is absent or inaccurate.
 */
export async function readJsonBodyLimited(request: Request, maxBytes: number): Promise<LimitedJsonResult> {
  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(contentLength) && (contentLength < 0 || contentLength > maxBytes)) {
    return { kind: "too_large" };
  }

  const reader = request.body?.getReader();
  if (!reader) return { kind: "invalid" };
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { kind: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { kind: "invalid" };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { kind: "ok", value: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return { kind: "invalid" };
  }
}


export type LimitedJsonObjectResult =
  | { kind: "ok"; value: Record<string, unknown> }
  | { kind: "too_large" }
  | { kind: "invalid" };

/**
 * Parse a bounded JSON request that must contain a plain object.
 * Use this for API handlers whose inputs are small structured payloads.
 */
export async function readJsonObjectLimited(
  request: Request,
  maxBytes: number
): Promise<LimitedJsonObjectResult> {
  const parsed = await readJsonBodyLimited(request, maxBytes);
  if (parsed.kind !== "ok") return parsed;
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return { kind: "invalid" };
  }
  return { kind: "ok", value: parsed.value as Record<string, unknown> };
}
