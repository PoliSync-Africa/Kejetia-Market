import { createHash } from "node:crypto";
import { getDatabase } from "@/lib/mongodb";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";

type AiLimitResult = { allowed: boolean; retryAfterSeconds: number };

let aiRateLimitIndexPromise: Promise<string> | null = null;

export async function consumeAiRateLimit(request: Request, route: string, limit: number, windowMs = 60 * 60 * 1000): Promise<AiLimitResult> {
  const ip = getTrustedClientIp(request) || "unknown";
  const key = createHash("sha256").update(`kejetia-ai:${route}:${ip}`).digest("hex");
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  const collection = (await getDatabase()).collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("ai_rate_limits");
  // Create the unique index once per server process, not on every AI request.
  if (!aiRateLimitIndexPromise) {
    aiRateLimitIndexPromise = Promise.all([
      collection.createIndex({ key: 1 }, { unique: true, name: "ai_rate_limits_key_unique" }),
      collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "ai_rate_limits_expiry" })
    ]).then(() => undefined).catch((error) => {
      aiRateLimitIndexPromise = null;
      throw error;
    });
  }
  await aiRateLimitIndexPromise;
  const update = [{
    $set: {
      windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
      count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
      expiresAt: new Date(now.getTime() + windowMs)
    }
  }];
  try {
    await collection.updateOne({ key }, update, { upsert: true });
  } catch (error) {
    // If two requests race to insert the same new key, retry as an update.
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
    await collection.updateOne({ key }, update);
  }
  const record = await collection.findOne({ key }, { projection: { count: 1, windowStart: 1 } });
  const allowed = Number(record?.count || 0) <= limit;
  const windowStart = record?.windowStart instanceof Date ? record.windowStart : now;
  return { allowed, retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000)) };
}
