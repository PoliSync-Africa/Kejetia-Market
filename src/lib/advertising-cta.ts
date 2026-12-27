import type { Db } from "mongodb";
import { ObjectId } from "mongodb";
import { normalizeAdCta, type AdCtaType } from "./advertising-rules.mjs";

export type ResolvedCampaignCta =
  | { ok: true; ctaType: AdCtaType; ctaTarget: string; destinationUrl: string }
  | { ok: false; error: string };

/**
 * Validate a promotion's action and, for Message, confirm the chosen listing is
 * live. When ownerUserId is given the listing must belong to that advertiser, so
 * nobody can point shoppers' messages at another vendor's listing.
 * destinationUrl stays filled for website actions so older readers keep working.
 */
export async function resolveCampaignCta(db: Db, input: unknown, ownerUserId: string | null): Promise<ResolvedCampaignCta> {
  const result = normalizeAdCta(input);
  if (!result.ok) return result;
  if (result.ctaType === "message") {
    const product = await db.collection("products").findOne(
      { _id: new ObjectId(result.ctaTarget), status: "active" },
      { projection: { sellerId: 1 } }
    );
    if (!product) return { ok: false, error: "The listing chosen for messages is not live. Choose a live listing." };
    if (ownerUserId && String(product.sellerId) !== ownerUserId) {
      return { ok: false, error: "Choose one of your own live listings for the Message action." };
    }
  }
  return { ok: true, ctaType: result.ctaType, ctaTarget: result.ctaTarget, destinationUrl: result.ctaType === "website" ? result.ctaTarget : "" };
}
