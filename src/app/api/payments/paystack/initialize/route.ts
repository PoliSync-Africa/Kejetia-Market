import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { isGuestOrderAuthorized } from "@/lib/guest-session";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, makeReference } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

function getPublicAppBaseUrl(request: Request): URL | null {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  try {
    const url = new URL(configured || request.url);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return null;
    if (configured && url.pathname !== "/") return null;
    return new URL(url.origin);
  } catch {
    return null;
  }
}

function isPaystackAuthorizationUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname.toLowerCase() === "checkout.paystack.com" &&
      !url.username &&
      !url.password;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503 });

  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  // Validate callback configuration before reading or claiming a payment session.
  const appBaseUrl = getPublicAppBaseUrl(request);
  if (!appBaseUrl) {
    return NextResponse.json({ error: "Payment checkout is temporarily unavailable because the application URL is not configured correctly." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!ObjectId.isValid(orderId)) return NextResponse.json({ error: "Valid orderId is required." }, { status: 400 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId) });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const accountOwnsOrder = Boolean(user && order.buyerId && String(order.buyerId) === String(user._id));
  const guestOwnsOrder = !order.buyerId && isGuestOrderAuthorized(request, orderId, order);
  if (!accountOwnsOrder && !guestOwnsOrder) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const ownerFilter = order.buyerId ? { buyerId: order.buyerId } : { guestSessionHash: order.guestSessionHash };
  if (order.status !== "pending_payment" || order.payment?.status === "paid") return NextResponse.json({ error: "This order is not awaiting payment." }, { status: 409 });
  if (String(order.currency || "GHS").toUpperCase() !== "GHS") return NextResponse.json({ error: "Only GHS orders are supported. Please recreate this order in Ghana cedis." }, { status: 409 });
  const existingReference = order.payment?.reference;
  const initializationStartedAt = order.payment?.initializationStartedAt;
  const recoveryAgeMs = 10 * 60 * 1000;

  if (existingReference) {
    const savedAuthorizationUrl = order.payment?.authorizationUrl;
    const startedAtMs = initializationStartedAt
      ? new Date(initializationStartedAt).getTime()
      : Number.NaN;
    const savedSessionAgeMs = Date.now() - startedAtMs;
    const recentSavedSession =
      Number.isFinite(startedAtMs) &&
      savedSessionAgeMs >= 0 &&
      savedSessionAgeMs <= recoveryAgeMs;

    // Fresh initialization responses may not be visible to the verify endpoint yet.
    // Resume the trusted, locally saved Paystack URL during this short grace period.
    if (
      order.payment?.provider === "paystack" &&
      isPaystackAuthorizationUrl(savedAuthorizationUrl) &&
      recentSavedSession
    ) {
      return NextResponse.json({
        provider: "paystack",
        reference: existingReference,
        authorizationUrl: savedAuthorizationUrl,
        ...(typeof order.payment?.accessCode === "string" ? { accessCode: order.payment.accessCode } : {}),
        resumed: true
      });
    }

    if (order.payment?.provider === "paystack" && isPaystackAuthorizationUrl(savedAuthorizationUrl)) {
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
        return NextResponse.json(
          { error: "Order totals are invalid. The existing checkout was not resumed." },
          { status: 409 }
        );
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

      const sessionNotFoundConfirmed =
        sessionVerifyResponse.status === 404 &&
        sessionVerifyPayload?.status === false &&
        typeof sessionVerifyPayload?.message === "string" &&
        /transaction reference not found/i.test(sessionVerifyPayload.message);

      if (!sessionMatchesOrder && !sessionNotFoundConfirmed) {
        return NextResponse.json(
          { error: "The existing Paystack checkout could not be verified against this order. Its reference has been preserved; do not start another payment." },
          { status: 409 }
        );
      }

      if (sessionMatchesOrder) {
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
          ...(typeof order.payment?.accessCode === "string" ? { accessCode: order.payment.accessCode } : {}),
          resumed: true
        });
      }
    }

    // Legacy payment references may predate initializationStartedAt. Verify them with Paystack
    // before allowing a new checkout so an old transaction cannot be charged twice.
    if (!Number.isFinite(startedAtMs) || Date.now() - startedAtMs > recoveryAgeMs) {
      let verifyResponse: Response;
      let verifyPayload: { status?: boolean; message?: string; data?: { status?: string; reference?: string } } | null;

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

      // Preserve successful and non-terminal transactions to avoid duplicate charges.
      // Only explicitly terminal failed/abandoned transactions or an explicit
      // "reference not found" response permit the stale reference to be released.
      const transactionStatus = String(verifyPayload?.data?.status || "").toLowerCase();
      const verifiedTransactionExists = verifyResponse.ok && verifyPayload?.status === true;
      const referenceMatches =
        String(verifyPayload?.data?.reference || "") === existingReference;

      if (verifiedTransactionExists && referenceMatches && transactionStatus === "success") {
        return NextResponse.json(
          { error: "Paystack confirms this transaction succeeded. Resume or reconcile that payment instead of starting another." },
          { status: 409 }
        );
      }

      if (
        verifiedTransactionExists &&
        referenceMatches &&
        (transactionStatus === "ongoing" || transactionStatus === "pending") &&
        order.payment?.provider === "paystack" &&
        typeof order.payment?.authorizationUrl === "string" &&
        isPaystackAuthorizationUrl(order.payment.authorizationUrl)
      ) {
        return NextResponse.json({
          provider: "paystack",
          reference: existingReference,
          authorizationUrl: order.payment.authorizationUrl,
          ...(typeof order.payment.accessCode === "string" ? { accessCode: order.payment.accessCode } : {})
        });
      }

      const terminalFailureConfirmed =
        verifiedTransactionExists &&
        referenceMatches &&
        (transactionStatus === "failed" || transactionStatus === "abandoned");

      const notFoundConfirmed =
        verifyResponse.status === 404 &&
        verifyPayload?.status === false &&
        typeof verifyPayload?.message === "string" &&
        /transaction reference not found/i.test(verifyPayload.message);

      if (!terminalFailureConfirmed && !notFoundConfirmed) {
        return NextResponse.json(
          { error: "The existing payment could not be safely verified. Its reference has been preserved; please try again later." },
          { status: 409 }
        );
      }

      const release = await db.collection("orders").updateOne(
        {
          _id: order._id,
          ...ownerFilter,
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
            "payment.initializationStartedAt": "",
            "payment.authorizationUrl": "",
            "payment.accessCode": ""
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
    } else if (
      order.payment?.provider === "paystack" &&
      typeof order.payment?.authorizationUrl === "string" &&
      isPaystackAuthorizationUrl(order.payment.authorizationUrl)
    ) {
      return NextResponse.json({
        provider: "paystack",
        reference: existingReference,
        authorizationUrl: order.payment.authorizationUrl,
        ...(typeof order.payment.accessCode === "string" ? { accessCode: order.payment.accessCode } : {})
      });
    } else {
      return NextResponse.json(
        { error: "A payment session already exists or is being initialized. Please refresh the order before trying again." },
        { status: 409 }
      );
    }
  }

  const subtotal = Number(order.subtotal);
  const orderItems = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const savedOrderFeeBps = order.platformFeeBps == null ? undefined : Number(order.platformFeeBps);
  const platformFee = calculateOrderPlatformFee(orderItems, savedOrderFeeBps);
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

  const email = (typeof user?.email === "string" && user.email.trim()
    ? user.email.trim()
    : typeof order.guestEmail === "string" && order.guestEmail.trim()
      ? order.guestEmail.trim()
      : typeof body?.email === "string" ? body.email.trim() : "").toLowerCase();
  if (!email) return NextResponse.json({ error: "A customer email is required for Paystack checkout." }, { status: 400 });
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address for Paystack checkout." }, { status: 400 });
  }

  // Construct the callback before claiming a reference so malformed configuration
  // cannot strand an order in an apparent payment-initialization state.
  const callback = new URL("/checkout/callback", appBaseUrl);
  callback.searchParams.set("orderId", order._id.toString());
  if (!order.buyerId) callback.searchParams.set("guest", "1");
  const callbackUrl = callback.toString();

  const reference = makeReference("KMPS", order._id);
  const claim = await db.collection("orders").updateOne(
    { _id: order._id, ...ownerFilter, status: "pending_payment", "payment.status": { $ne: "paid" },
      $or: [{ "payment.reference": { $exists: false } }, { "payment.reference": null }, { "payment.reference": "" }] },
    { $set: { "payment.provider": "paystack", "payment.reference": reference, "payment.initializationStartedAt": new Date(), updatedAt: new Date() } }
  );
  if (claim.modifiedCount !== 1) return NextResponse.json({ error: "Payment initialization is already in progress or a payment session already exists. Please refresh the order before trying again." }, { status: 409 });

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

  const checkoutUrl = payload.data.authorization_url;
  if (!isPaystackAuthorizationUrl(checkoutUrl)) {
    return NextResponse.json(
      { error: "Paystack returned an invalid checkout URL. The payment reference has been preserved; contact support before retrying." },
      { status: 502 }
    );
  }
  const accessCode = typeof payload.data.access_code === "string" ? payload.data.access_code : undefined;
  const savedCheckout = await db.collection("orders").updateOne(
    {
      _id: order._id,
      ...ownerFilter,
      status: "pending_payment",
      "payment.status": { $ne: "paid" },
      "payment.provider": "paystack",
      "payment.reference": reference
    },
    {
      $set: {
        "payment.authorizationUrl": checkoutUrl,
        ...(accessCode ? { "payment.accessCode": accessCode } : {}),
        updatedAt: new Date()
      }
    }
  );

  if (savedCheckout.modifiedCount !== 1) {
    return NextResponse.json(
      { error: "Paystack created a checkout session, but the order state changed before it could be saved. The payment reference has been preserved; contact support before starting another payment." },
      { status: 409 }
    );
  }

  return NextResponse.json({ provider: "paystack", reference, authorizationUrl: checkoutUrl, ...(accessCode ? { accessCode } : {}) });
}
