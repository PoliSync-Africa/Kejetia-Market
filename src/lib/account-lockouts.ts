import type { Db } from "mongodb";

type AccountLockoutRecord = {
  key: string;
  failures?: number;
  windowStartedAt?: Date;
  lockedUntil?: Date;
  lockoutCount?: number;
  updatedAt?: Date;
  expiresAt?: Date;
};

const indexSetupByDatabase = new WeakMap<Db, Promise<void>>();

async function ensureAccountLockoutIndexes(db: Db) {
  let setup = indexSetupByDatabase.get(db);
  if (!setup) {
    setup = (async () => {
      const collection = db.collection<AccountLockoutRecord>("auth_account_lockouts");
      await collection.createIndex({ key: 1 }, { unique: true });
      await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    })();
    indexSetupByDatabase.set(db, setup);
  }
  await setup;
}

const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const FAILURE_THRESHOLD = 5;

export async function getAccountLockout(db: Db, key: string, now = new Date()) {
  await ensureAccountLockoutIndexes(db);
  const record = await db.collection<AccountLockoutRecord>("auth_account_lockouts").findOne(
    { key },
    { projection: { lockedUntil: 1 } }
  );
  const lockedUntil = record?.lockedUntil;
  if (lockedUntil instanceof Date && lockedUntil.getTime() > now.getTime()) {
    return { locked: true, retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000)) };
  }
  return { locked: false, retryAfterSeconds: 0 };
}

export async function recordAccountAuthFailure(db: Db, key: string, now = new Date()) {
  await ensureAccountLockoutIndexes(db);
  const collection = db.collection<AccountLockoutRecord>("auth_account_lockouts");
  const cutoff = new Date(now.getTime() - FAILURE_WINDOW_MS);
  // One atomic pipeline update prevents concurrent failures from losing increments.
  await collection.updateOne(
    { key },
    [{
      $set: {
        lockoutCount: { $ifNull: ["$lockoutCount", 0] },
        windowStartedAt: {
          $cond: [
            { $gt: ["$windowStartedAt", cutoff] },
            "$windowStartedAt",
            now
          ]
        },
        failures: {
          $cond: [
            { $gt: ["$windowStartedAt", cutoff] },
            { $add: [{ $ifNull: ["$failures", 0] }, 1] },
            1
          ]
        },
        updatedAt: now,
        expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000)
      }
    }, {
      $set: {
        lockedUntil: {
          $cond: [
            { $gte: ["$failures", FAILURE_THRESHOLD] },
            {
              $dateAdd: {
                startDate: now,
                unit: "millisecond",
                amount: {
                  $switch: {
                    branches: [
                      { case: { $eq: ["$lockoutCount", 0] }, then: 900000 },
                      { case: { $eq: ["$lockoutCount", 1] }, then: 1800000 }
                    ],
                    default: 3600000
                  }
                }
              }
            },
            "$lockedUntil"
          ]
        },
        lockoutCount: {
          $cond: [
            { $gte: ["$failures", FAILURE_THRESHOLD] },
            { $add: ["$lockoutCount", 1] },
            "$lockoutCount"
          ]
        },
        failures: {
          $cond: [
            { $gte: ["$failures", FAILURE_THRESHOLD] },
            0,
            "$failures"
          ]
        }
      }
    }],
    { upsert: true }
  );
}

export async function clearAccountAuthFailures(db: Db, key: string) {
  await ensureAccountLockoutIndexes(db);
  await db.collection("auth_account_lockouts").deleteOne({ key });
}
