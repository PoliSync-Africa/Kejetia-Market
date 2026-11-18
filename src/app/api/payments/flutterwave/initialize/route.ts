import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getCurrentUser } from "@/lib/auth";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, makeReference } from "@/lib/payments";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

function isFlutterwaveCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      ["checkout.flutterwave.com", "flutterwave.com"].includes(url.hostname.toLowerCase()) &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const secret = process.env.FLW_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Flutterwave is not configured." }, { status: 503 });

  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  const orderId = typeof body.orderId === "string" ? body.orderId : "";
  if (!ObjectId.isValid(orderId)) return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });

  const db = await getDatabase();
  const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId), buyerId: user._id });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.status !== "pending_payment" || order.payment?.status === "paid") return NextResponse.json({ error: "This order is not awaiting payment." }, { status: 409 });
  if (String(order.currency || "GHS").toUpperCase() !== "GHS") return NextResponse.json({ error: "Only GHS orders are supported. Please recreate this order in Ghana cedis." }, { status: 409 });
  // Reuse a previously issued checkout URL instead of creating a second
  // provider session. This lets buyers resume abandoned checkout safely while
  // keeping the same reference to prevent duplicate charges.
  const existingReference = typeof order.payment?.reference === "string" ? order.payment.reference : "";
  const existingCheckoutUrl = order.payment?.authorizationUrl;
  if (existingReference && order.payment?.provider === "flutterwave" && existingCheckoutUrl) {
    if (!isFlutterwaveCheckoutUrl(existingCheckoutUrl)) {
      return NextResponse.json({ error: "The existing checkout session needs support review. Do not start another payment." }, { status: 409 });
    }
    return NextResponse.json({
      provider: "flutterwave",
      reference: existingReference,
      checkoutUrl: existingCheckoutUrl,
      resumed: true
    });
  }

  // Reuse a previously issued checkout URL instead of creating a second
  // provider session. This lets buyers resume abandoned checkout safely while
  // keeping the same reference to prevent duplicate charges.
  const existingReference = typeof order.payment?.reference === "string" ? order.payment.reference : "";
  const existingCheckoutUrl = order.payment?.authorizationUrl;
  if (existingReference && order.payment?.provider === "flutterwave" && existingCheckoutUrl) {
    if (!isFlutterwaveCheckoutUrl(existingCheckoutUrl)) {
      return NextResponse.json({ error: "The existing checkout session needs support review. Do not start another payment." }, { status: 409 });
    }
    return NextResponse.json({
      provider: "flutterwave",
      reference: existingReference,
      checkoutUrl: existingCheckoutUrl,
      resumed: true
    });
  }

  const items = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const savedFeeBps = order.platformFeeBps == null ? undefined : Number(order.platformFeeBps);
  const platformFee = calculateOrderPlatformFee(items, savedFeeBps);
  let expectedTotal: number;
  try {
    expectedTotal = calculateOrderPayableTotal({
      subtotal: Number(order.subtotal),
      shippingFee: Number(order.shippingFee || 0),
      deliveryFee: Number(order.deliveryFee || 0),
      tax: Number(order.tax || 0),
      discount: Number(order.discount || 0)
    });
  } catch {
    return NextResponse.json({ error: "Order totals are invalid. Please recreate your order." }, { status: 409 });
  }
  const subunit = amountToSubunit(expectedTotal);
  if (!Number.isFinite(platformFee) || Math.round(Number(order.platformFee) * 100) / 100 !== platformFee ||
      Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
      !Number.isSafeInteger(subunit) || subunit <= 0) {
    return NextResponse.json({ error: "Order totals are inconsistent or outside the supported payment range." }, { status: 409 });
  }

  const email = (typeof user.email === "string" && user.email.trim()
    ? user.email.trim()
    : typeof body.email === "string" ? body.email.trim() : "").toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "A valid customer email is required for Flutterwave checkout." }, { status: 400 });
  }

  // A reference with no saved checkout URL can be reclaimed only after
  // all order validations succeed. This avoids refreshing the 15-minute lock
  // when the request is rejected for invalid totals or customer email.
  const reference = makeReference("KMFW", order._id);
  let referenceAlreadyClaimed = false;
  if (existingReference) {
    const startedAt = order.payment?.initializationStartedAt;
    const startedAtMs = startedAt ? new Date(startedAt).getTime() : Number.NaN;
    const staleBefore = new Date(Date.now() - 15 * 60 * 1000);
    const safeToReclaim = order.payment?.provider === "flutterwave" &&
      !order.payment?.authorizationUrl &&
      Number.isFinite(startedAtMs) &&
      startedAtMs < staleBefore.getTime();

    if (!safeToReclaim) {
      return NextResponse.json({ error: "A payment session already exists or is still being reconciled. Do not start another payment until the existing attempt is verified." }, { status: 409 });
    }

    const reclaimed = await db.collection("orders").updateOne(
      {
        _id: order._id,
        buyerId: user._id,
        status: "pending_payment",
        "payment.status": { $ne: "paid" },
        "payment.provider": "flutterwave",
        "payment.reference": existingReference,
        "payment.initializationStartedAt": { $lte: staleBefore },
        $or: [
          { "payment.authorizationUrl": { $exists: false } },
          { "payment.authorizationUrl": null },
          { "payment.authorizationUrl": "" }
        ]
      },
      {
        $set: {
          "payment.reference": reference,
          "payment.initializationStartedAt": new Date(),
          updatedAt: new Date()
        },
        $unset: { "payment.authorizationUrl": "" }
      }
    );
    if (reclaimed.modifiedCount !== 1) {
      return NextResponse.json({ error: "The previous payment attempt changed while retrying. Refresh the order and verify its status before trying again." }, { status: 409 });
    }
    referenceAlreadyClaimed = true;
  }

  if (!referenceAlreadyClaimed) {
    const claim = await db.collection("orders").updateOne(
      { _id: order._id, buyerId: user._id, status: "pending_payment", "payment.status": { $ne: "paid" },
        $or: [{ "payment.reference": { $exists: false } }, { "payment.reference": null }, { "payment.reference": "" }] },
      { $set: { "payment.provider": "flutterwave", "payment.reference": reference, "payment.initializationStartedAt": new Date(), updatedAt: new Date() } }
    );
    if (claim.modifiedCount !== 1) return NextResponse.json({ error: "Payment initialization is already in progress or a payment session exists. Refresh the order before retrying." }, { status: 409 });
  }

  const callback = new URL("/checkout/callback", process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin);
  callback.searchParams.set("orderId", order._id.toString());
  callback.searchParams.set("provider", "flutterwave");

  let response: Response;
  let payload: { status?: string; message?: string; data?: { link?: string } } | null;
  try {
    response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: reference,
        amount: Number(expectedTotal.toFixed(2)),
        currency: "GHS",
        redirect_url: callback.toString(),
        customer: { email },
        meta: { orderId: order._id.toString() },
        customizations: { title: "Kejetia Market", description: "Order payment" }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    return NextResponse.json({ error: "Flutterwave checkout could not be confirmed. The payment reference is preserved to prevent duplicate charges; verify or contact support before retrying." }, { status: 502 });
  }

  if (!response.ok || payload?.status !== "success" || !isFlutterwaveCheckoutUrl(payload.data?.link)) {
    return NextResponse.json({ error: "Flutterwave checkout could not be confirmed. The payment reference is preserved for safe reconciliation." }, { status: 502 });
  }
  const saved = await db.collection("orders").updateOne(
    { _id: order._id, buyerId: user._id, status: "pending_payment", "payment.status": { $ne: "paid" }, "payment.provider": "flutterwave", "payment.reference": reference },
    { $set: { "payment.authorizationUrl": payload.data.link, updatedAt: new Date() } }
  );
  if (saved.modifiedCount !== 1) return NextResponse.json({ error: "Flutterwave created a checkout session, but the order state changed. The reference is preserved; contact support before paying again." }, { status: 409 });
  return NextResponse.json({ provider: "flutterwave", reference, checkoutUrl: payload.data.link });
}
