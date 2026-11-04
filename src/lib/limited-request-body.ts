export type LimitedBodyResult =
  | { kind: "ok"; bytes: Uint8Array }
  | { kind: "too_large" }
  | { kind: "invalid" };

/**
 * Buffer a request only after enforcing a strict byte limit. Content-Length is
 * an optimization; streamed byte counting remains authoritative.
 */
export async function readRequestBodyLimited(request: Request, maxBytes: number): Promise<LimitedBodyResult> {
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
  return { kind: "ok", bytes };
}

export type LimitedJsonResult =
  | { kind: "ok"; value: unknown }
  | { kind: "too_large" }
  | { kind: "invalid" };

export async function readJsonBodyLimited(request: Request, maxBytes: number): Promise<LimitedJsonResult> {
  const result = await readRequestBodyLimited(request, maxBytes);
  if (result.kind !== "ok") return result;
  try {
    return { kind: "ok", value: JSON.parse(new TextDecoder().decode(result.bytes)) as unknown };
  } catch {
    return { kind: "invalid" };
  }
}
