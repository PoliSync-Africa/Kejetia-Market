import { createHmac, randomInt } from "node:crypto";

export const DIRECT_DEAL_CODE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const DIRECT_DEAL_ATTEMPT_WINDOW_MS = 60 * 60 * 1000;
export const DIRECT_DEAL_MAX_CODE_ATTEMPTS = 10;

export type DirectDealInput = {
  buyerEmail: string;
  productDescription: string;
  quantity: number;
  agreedPrice: number;
  currency: "GHS";
  deliveryPersonName: string;
  deliveryPersonPhone: string;
  originTown: string;
  destinationTown: string;
  destinationAddress: string;
  deliveryNotes: string;
};

export function generateDirectDealCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashDirectDealCode(code: string, secret = process.env.ORIGIN_VERIFY_SECRET || "") {
  if (!secret || secret.length < 32) throw new Error("Direct-deal code hashing secret is not configured.");
  return createHmac("sha256", secret).update(code, "utf8").digest("hex");
}

export function normalizeDirectDealInput(value: Record<string, unknown>): DirectDealInput | null {
  const text = (key: string, max: number) => typeof value[key] === "string" ? (value[key] as string).trim().slice(0, max) : "";
  const buyerEmail = text("buyerEmail", 254).toLowerCase();
  const productDescription = text("productDescription", 240);
  const quantity = Number(value.quantity);
  const agreedPrice = Number(value.agreedPrice);
  const currency = value.currency === undefined ? "GHS" : value.currency;
  const deliveryPersonName = text("deliveryPersonName", 120);
  const deliveryPersonPhone = text("deliveryPersonPhone", 40);
  const originTown = text("originTown", 120);
  const destinationTown = text("destinationTown", 120);
  const destinationAddress = text("destinationAddress", 240);
  const deliveryNotes = text("deliveryNotes", 500);
  if ((buyerEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(buyerEmail)) ||
      !productDescription || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100_000 ||
      !Number.isFinite(agreedPrice) || agreedPrice <= 0 || agreedPrice > 100_000_000 ||
      currency !== "GHS" || !deliveryPersonName || !deliveryPersonPhone ||
      !originTown || !destinationTown || !destinationAddress) return null;
  return { buyerEmail, productDescription, quantity, agreedPrice: Math.round(agreedPrice * 100) / 100, currency: "GHS", deliveryPersonName, deliveryPersonPhone, originTown, destinationTown, destinationAddress, deliveryNotes };
}

export function isSixDigitCode(value: unknown): value is string {
  return typeof value === "string" && /^\d{6}$/.test(value);
}
