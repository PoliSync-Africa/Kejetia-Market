import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, makeReference } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!ObjectId.isValid(orderId)) return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId), buyerId: user._id });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.status !== "pending_payment" || order.payment?.status === "paid") return NextResponse.json({ error: "This order is not awaiting payment." }, { status: 409 });
  if (String(order.currency || "GHS").toUpperCase() !== "GHS") return NextResponse.json({ error: "Only GHS orders are supported. Please recreate this order in Ghana cedis." }, { status: 409 });
  const existingReference = order.payment?.reference;
  const initializationStartedAt = order.payment?.initializationStartedAt;
  const recoveryAgeMs = 10 * 60 * 1000;

  if (existingReference) {
    // Before resuming a saved checkout URL, verify the existing reference with Paystack.
    // A stale checkout link must never be returned for an already-paid or terminal transaction.
    const savedAuthorizationUrl = order.payment?.authorizationUrl;
    if (order.payment?.provider === "paystack" &&
        typeof savedAuthorizationUrl === "string" &&
        /^https:\/\/checkout\.paystack\.com\//i.test(savedAuthorizationUrl)) {
      let sessionVerifyResponse: Response;
      let sessionVerifyPayload: {
        status?: boolean;
        message?: string;
        data?: {
          status?: string;
          reference?: string;
          amount?: number | string;
          currency?: string;
        };
      } | null;

      try {
        sessionVerifyResponse = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(existingReference)}`,
          {
            method: "GET",
            headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
            cache: "no-store",
            signal: AbortSignal.timeout(10_000)
          }
        );
        sessionVerifyPayload = await sessionVerifyResponse.json().catch(() => null);
      } catch {
        return NextResponse.json(
          { error: "Paystack could not be reached to verify the existing checkout. The reference has been preserved; please try again later." },
          { status: 502 }
        );
      }

      const verifiedSession = sessionVerifyPayload?.data;
      const sessionItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
      let sessionExpectedTotal: number;
      try {
        sessionExpectedTotal = calculateOrderPayableTotal({
          subtotal: Number(order.subtotal),
          shippingFee: Number(order.shippingFee || 0),
          deliveryFee: Number(order.deliveryFee || 0),
          tax: Number(order.tax || 0),
          discount: Number(order.discount || 0)
        });
      } catch {
        return NextResponse.json({ error: "Order totals are invalid. The existing checkout was not resumed." }, { status: 409 });
      }
      const sessionExpectedAmount = amountToSubunit(sessionExpectedTotal);
      const sessionVerifiedAmount = Number(verifiedSession?.amount);
      const sessionMatchesOrder =
        sessionVerifyResponse.ok &&
        sessionVerifyPayload?.status === true &&
        String(verifiedSession?.reference || "") === existingReference &&
        Number.isSafeInteger(sessionExpectedAmount) &&
        sessionExpectedAmount > 0 &&
        Number.isSafeInteger(sessionVerifiedAmount) &&
        sessionVerifiedAmount === sessionExpectedAmount &&
        String(verifiedSession?.currency || "").toUpperCase() === "GHS";

      if (!sessionMatchesOrder) {
        return NextResponse.json(
          { error: "The existing Paystack checkout could not be verified against this order. Its reference has been preserved; do not start another payment." },
          { status: 409 }
        );
      }

      const sessionStatus = String(verifiedSession?.status || "").toLowerCase();
      if (sessionStatus === "success") {
        return NextResponse.json(
          { error: "Paystack reports this transaction as successful. Verify the payment status before attempting checkout again.", verificationRequired: true },
          { status: 409 }
        );
      }

      if (["failed", "abandoned", "cancelled", "expired"].includes(sessionStatus)) {
        return NextResponse.json(
          { error: "Paystack reports that this checkout is no longer active. The existing reference was preserved for safe reconciliation; do not pay through an old checkout link." },
          { status: 409 }
        );
      }

      if (!["pending", "ongoing", "queued"].includes(sessionStatus)) {
        return NextResponse.json(
          { error: "Paystack returned an unrecognized transaction status. The existing checkout was not resumed; please try again later." },
          { status: 409 }
        );
      }

      return NextResponse.json({
        provider: "paystack",
        reference: existingReference,
        authorizationUrl: savedAuthorizationUrl,
        resumed: true
      });
    }

    const startedAtMs = initializationStartedAt
      ? new Date(initializationStartedAt).getTime()
      : Number.NaN;

    if (Number.isFinite(startedAtMs) && Date.now() - startedAtMs > recoveryAgeMs) {
      let verifyResponse: Response;
      let verifyPayload: { status?: boolean; message?: string } | null;

      try {
        verifyResponse = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(existingReference)}`,
          {
            method: "GET",
            headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
            cache: "no-store",
            signal: AbortSignal.timeout(10_000)
          }
        );
        verifyPayload = await verifyResponse.json().catch(() => null);
      } catch {
        return NextResponse.json(
          { error: "Paystack could not be reached to verify the existing payment. Its reference has been preserved; please try again later." },
          { status: 502 }
        );
      }

      // If Paystack knows this reference, preserve it regardless of its current status.
      if (verifyResponse.ok && verifyPayload?.status === true) {
        return NextResponse.json(
          { error: "A Paystack transaction already exists for this order. Resume or reconcile that payment instead of starting another." },
          { status: 409 }
        );
      }

      // Release only when Paystack explicitly confirms that this reference was not found.
      const notFoundConfirmed =
        verifyResponse.status === 404 &&
        typeof verifyPayload?.message === "string" &&
        /transaction reference not found/i.test(verifyPayload.message);

      if (!notFoundConfirmed) {
        return NextResponse.json(
          { error: "The existing payment could not be safely verified. Its reference has been preserved; please try again later." },
          { status: 409 }
        );
      }

      const release = await db.collection("orders").updateOne(
        {
          _id: order._id,
          buyerId: user._id,
          status: "pending_payment",
          "payment.status": { $ne: "paid" },
          "payment.provider": "paystack",
          "payment.reference": existingReference,
          "payment.initializationStartedAt": initializationStartedAt
        },
        {
          $unset: {
            "payment.provider": "",
            "payment.reference": "",
            "payment.initializationStartedAt": ""
          },
          $set: { updatedAt: new Date() }
        }
      );

      if (release.modifiedCount !== 1) {
        return NextResponse.json(
          { error: "The payment state changed during recovery. Refresh the order before trying again." },
          { status: 409 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "A payment session already exists or is being initialized. Please refresh the order before trying again." },
        { status: 409 }
      );
    }
  }

  const subtotal = Number(order.subtotal);
  const orderItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const platformFee = calculateOrderPlatformFee(orderItems);
  let expectedTotal: number;
  try {
    expectedTotal = calculateOrderPayableTotal({
      subtotal,
      shippingFee: Number(order.shippingFee || 0),
      deliveryFee: Number(order.deliveryFee || 0),
      tax: Number(order.tax || 0),
      discount: Number(order.discount || 0)
    });
  } catch {
    return NextResponse.json({ error: "Order totals are invalid or inconsistent. Please recreate your order." }, { status: 409 });
  }
  const amountInSubunit = amountToSubunit(expectedTotal);
  if (!Number.isFinite(subtotal) || subtotal <= 0 ||
      !Number.isFinite(platformFee) || platformFee < 0 ||
      !Number.isFinite(expectedTotal) || expectedTotal <= 0 ||
      !Number.isSafeInteger(amountInSubunit) || amountInSubunit <= 0 ||
      Math.round(Number(order.platformFee) * 100) / 100 !== platformFee ||
      Math.round(Number(order.total) * 100) / 100 !== expectedTotal) {
    return NextResponse.json({ error: "Order totals are inconsistent or outside the supported payment range. Please recreate your order." }, { status: 409 });
  }

  const email = (typeof user.email === "string" && user.email.trim()
    ? user.email.trim()
    : typeof body?.email === "string" ? body.email.trim() : "").toLowerCase();
  if (!email) return NextResponse.json({ error: "A customer email is required for Paystack checkout." }, { status: 400 });
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address for Paystack checkout." }, { status: 400 });
  }

  const reference = makeReference("KMPS", order._id);
  const claim = await db.collection("orders").updateOne(
    { _id: order._id, buyerId: user._id, status: "pending_payment", "payment.status": { $ne: "paid" },
      $or: [{ "payment.reference": { $exists: false } }, { "payment.reference": null }, { "payment.reference": "" }] },
    { $set: { "payment.provider": "paystack", "payment.reference": reference, "payment.initializationStartedAt": new Date(), updatedAt: new Date() } }
  );
  if (claim.modifiedCount !== 1) return NextResponse.json({ error: "Payment initialization is already in progress or a payment session already exists. Please refresh the order before trying again." }, { status: 409 });

  const callback = new URL("/checkout/callback", process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin);
  callback.searchParams.set("orderId", order._id.toString());
  const callbackUrl = callback.toString();

  let response: Response;
  let payload: { status?: boolean; data?: { authorization_url?: string; access_code?: string } } | null;
  try {
    response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        amount: String(amountInSubunit),
        currency: "GHS",
        reference,
        callback_url: callbackUrl,
        metadata: { orderId: order._id.toString() }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    // The request may have reached Paystack even if this server timed out.
    // Preserve the reference so recovery can verify it before any retry.
    return NextResponse.json(
      { error: "Paystack checkout could not be confirmed. The payment reference has been preserved to prevent duplicate charges; refresh the order before retrying." },
      { status: 502 }
    );
  }

  if (!response.ok || !payload?.status || !payload?.data?.authorization_url) {
    // A failed response can be ambiguous. Keep the reference and verify it
    // before permitting another initialization attempt.
    return NextResponse.json(
      { error: "Paystack checkout could not be confirmed. The payment reference has been preserved to prevent duplicate charges; refresh the order before retrying." },
      { status: 502 }
    );
  }

  const savedSession = await db.collection("orders").updateOne(
    {
      _id: order._id,
      buyerId: user._id,
      status: "pending_payment",
      "payment.status": { $ne: "paid" },
      "payment.provider": "paystack",
      "payment.reference": reference
    },
    {
      $set: {
        "payment.authorizationUrl": payload.data.authorization_url,
        updatedAt: new Date()
      }
    }
  );

  if (savedSession.modifiedCount !== 1) {
    return NextResponse.json(
      { error: "Paystack created a checkout session, but the order state changed before it could be saved. Please contact support before attempting another payment." },
      { status: 409 }
    );
  }

  return NextResponse.json({ provider: "paystack", reference, authorizationUrl: payload.data.authorization_url, accessCode: payload.data.access_code });
}
