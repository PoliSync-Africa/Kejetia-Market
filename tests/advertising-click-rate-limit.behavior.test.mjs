import test from "node:test";
import assert from "node:assert/strict";
import { consumeAuthRateLimit, ensureAuthRateLimitIndexes } from "../src/lib/auth-rate-limits.ts";

function createRateLimitDb() {
  const records = new Map();
  const limits = {
    aggregate: () => ({ toArray: async () => [] }),
    listIndexes: () => ({ toArray: async () => [
      { name: "auth_rate_limit_key_unique", key: { key: 1 }, unique: true, partialFilterExpression: { key: { $type: "string" } } },
      { name: "auth_rate_limit_expiry", key: { expiresAt: 1 }, expireAfterSeconds: 0 }
    ] }),
    createIndex: async () => "index-created",
    findOneAndUpdate: async (filter, update) => {
      const existing = records.get(filter.key);
      const pipeline = Array.isArray(update) ? update[0]?.$set : null;
      assert.ok(pipeline, "rate-limit counter update must be atomic");
      const cutoff = pipeline.windowStart.$cond[0].$gt[1];
      const now = pipeline.windowStart.$cond[2];
      const activeWindow = existing?.windowStart instanceof Date && existing.windowStart > cutoff;
      const record = {
        key: filter.key,
        windowStart: activeWindow ? existing.windowStart : now,
        count: activeWindow ? (existing.count || 0) + 1 : 1,
        expiresAt: pipeline.expiresAt
      };
      records.set(filter.key, record);
      return record;
    },
    updateOne: async (filter, update, options = {}) => {
      const existing = records.get(filter.key);
      const pipeline = Array.isArray(update) ? update[0]?.$set : null;
      if (pipeline) {
        const windowStart = pipeline.windowStart.$cond[0].$gt[1];
        const now = pipeline.windowStart.$cond[2];
        const activeWindow = existing?.windowStart instanceof Date && existing.windowStart > windowStart;
        records.set(filter.key, {
          key: filter.key,
          windowStart: activeWindow ? existing.windowStart : now,
          count: activeWindow ? (existing.count || 0) + 1 : 1,
          expiresAt: pipeline.expiresAt
        });
      } else if (options.upsert && !existing) {
        records.set(filter.key, { key: filter.key, ...update.$setOnInsert });
      }
      return { acknowledged: true };
    },
    findOne: async filter => records.get(filter.key) || null
  };
  return { collection: name => {
    assert.equal(name, "auth_rate_limits");
    return limits;
  }};
}

test("advertising click limiter allows 20 clicks and rejects the 21st in a 15-minute window", async () => {
  const db = createRateLimitDb();
  const start = new Date("2026-11-23T12:00:00.000Z");
  const key = "advertising-click-measurement:hashed-visitor";

  for (let click = 1; click <= 20; click++) {
    assert.equal(await consumeAuthRateLimit(db, key, 20, 15 * 60 * 1000, start), true, `click ${click} should be allowed`);
  }
  assert.equal(await consumeAuthRateLimit(db, key, 20, 15 * 60 * 1000, start), false, "21st click should be rejected");
});

test("advertising click limiter resets after the 15-minute window and isolates visitor keys", async () => {
  const db = createRateLimitDb();
  const start = new Date("2026-11-23T12:00:00.000Z");
  const key = "advertising-click-measurement:hashed-visitor";

  for (let click = 0; click < 20; click++) {
    await consumeAuthRateLimit(db, key, 20, 15 * 60 * 1000, start);
  }
  assert.equal(await consumeAuthRateLimit(db, key, 20, 15 * 60 * 1000, new Date(start.getTime() + 15 * 60 * 1000 + 1)), true);
  assert.equal(await consumeAuthRateLimit(db, "advertising-click-measurement:other-hash", 20, 15 * 60 * 1000, start), true);
});


test("auth rate-limit index preflight is isolated per database connection", async () => {
  const validDb = createRateLimitDb();
  const invalidLimits = {
    listIndexes: () => ({ toArray: async () => [] })
  };
  const invalidDb = {
    collection: name => {
      assert.equal(name, "auth_rate_limits");
      return invalidLimits;
    }
  };

  await ensureAuthRateLimitIndexes(validDb);
  await assert.rejects(
    ensureAuthRateLimitIndexes(invalidDb),
    /Auth rate-limit indexes are missing or misconfigured/
  );
});


test("auth rate-limit index preflight is cached across Db wrappers for the same client and database", async () => {
  const client = {};
  let preflightCalls = 0;
  const createDbWrapper = () => ({
    client,
    databaseName: "KejetiaTest",
    collection: name => {
      assert.equal(name, "auth_rate_limits");
      return {
        listIndexes: () => ({
          toArray: async () => {
            preflightCalls += 1;
            return [
              { name: "auth_rate_limit_key_unique", key: { key: 1 }, unique: true, partialFilterExpression: { key: { $type: "string" } } },
              { name: "auth_rate_limit_expiry", key: { expiresAt: 1 }, expireAfterSeconds: 0 }
            ];
          }
        })
      };
    }
  });

  await ensureAuthRateLimitIndexes(createDbWrapper());
  await ensureAuthRateLimitIndexes(createDbWrapper());
  assert.equal(preflightCalls, 1, "index inspection should run once per database per MongoDB client");
});
