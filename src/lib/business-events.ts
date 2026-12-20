import type { Db } from "mongodb";
import { businessEventRecord, type BusinessEventName } from "@/lib/kejetia-assist-rules.mjs";

let indexesPromise: Promise<void> | null = null;

async function ensureIndexes(db: Db) {
  if (!indexesPromise) indexesPromise = Promise.all([
    db.collection("marketplace_business_events").createIndex({ event: 1, createdAt: -1 }, { name: "business_event_created_at" }),
    db.collection("marketplace_business_events").createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 400, name: "ttl_marketplace_business_events_400d" })
  ]).then(() => undefined).catch(error => { indexesPromise = null; throw error; });
  await indexesPromise;
}

/**
 * Count a business moment (promotion sent, payment confirmed, complaint sent)
 * for the Super Admin. Holds codes and amounts only. The key makes repeats
 * harmless, and a failure here never undoes the action being counted.
 */
export async function recordBusinessEvent(db: Db, event: BusinessEventName, key: string, details: Record<string, unknown> = {}): Promise<void> {
  try {
    const record = businessEventRecord(event, details);
    if (!record || !/^[a-z0-9_:-]{8,120}$/.test(key)) return;
    await ensureIndexes(db);
    await db.collection<{ _id: string }>("marketplace_business_events").updateOne({ _id: key }, { $setOnInsert: record }, { upsert: true });
  } catch {
    // Measurement must never interrupt the action it measures.
  }
}
