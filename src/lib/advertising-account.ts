import type { Db } from "mongodb";

export const ADS_FROZEN_MESSAGE = "Advertising is paused on this account by Kejetia Market. Contact support if you believe this is a mistake.";

/** True when a Super Admin has frozen advertising for this account. */
export async function isAdvertisingFrozen(db: Db, userId: unknown): Promise<boolean> {
  const frozen = await db.collection("users").findOne(
    { _id: userId as never, adsFrozen: { $exists: true } },
    { projection: { _id: 1 } }
  );
  return Boolean(frozen);
}
