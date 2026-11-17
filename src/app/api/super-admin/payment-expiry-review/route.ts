import { NextResponse } from "next/server";
import { ObjectId, type Document } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

type PaymentExpiryReviewAuditEntry = {
  reviewedAt: Date;
  reviewedBy: string;
  note: string;
};

type PaymentExpiryReviewOrder = Document & {
  _id: ObjectId;
  status: string;
  inventoryRestored?: boolean;
  updatedAt?: Date;
  // MongoDB driver update operators need dotted array paths declared explicitly.
  "payment.expiryReviewAudit"?: PaymentExpiryReviewAuditEntry[];
  payment: Document & {
    expiryReviewRequired?: boolean;
    status?: string;
    expiryReviewAudit?: PaymentExpiryReviewAuditEntry[];
  };
};

export const dynamic = "force-dynamic";

export async function GET() {
  const reviewer = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!reviewer) return NextResponse.json({ error: "Super-admin access with recent MFA required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const rows = await db.collection("orders").find({
    "payment.expiryReviewRequired": true,
    status: "pending_payment",
    inventoryRestored: { $ne: true },
    "payment.status": { $ne: "paid" }
  }, {
    projection: {
      _id: 1, status: 1, createdAt: 1, updatedAt: 1, total: 1, currency: 1,
      "payment.provider": 1, "payment.reference": 1, "payment.status": 1,
      "payment.expiryReviewReason": 1, "payment.expiryReviewRequiredAt": 1,
      "payment.expiryReviewRetryAfter": 1, "payment.expiryReviewAttempts": 1,
      "payment.expiryReviewAudit": 1
    }
  }).sort({ "payment.expiryReviewRequiredAt": 1 }).limit(100).toArray();

  const orders = rows.map((row) => {
    const payment = row.payment || {};
    const audit = Array.isArray(payment.expiryReviewAudit) ? payment.expiryReviewAudit : [];
    const lastReview = audit.length ? audit[audit.length - 1] : null;
    return {
      orderId: row._id instanceof ObjectId ? row._id.toString() : String(row._id),
      status: String(row.status || "unknown"),
      createdAt: row.createdAt || null,
      total: typeof row.total === "number" ? row.total : null,
      currency: typeof row.currency === "string" && /^[A-Z]{3}$/.test(row.currency) ? row.currency : "GHS",
      provider: typeof payment.provider === "string" ? payment.provider : "unknown",
      paymentStatus: typeof payment.status === "string" ? payment.status : "unknown",
      reason: typeof payment.expiryReviewReason === "string" ? payment.expiryReviewReason : "unspecified",
      reviewRequiredAt: payment.expiryReviewRequiredAt || null,
      retryAfter: payment.expiryReviewRetryAfter || null,
      attempts: Number.isSafeInteger(payment.expiryReviewAttempts) ? payment.expiryReviewAttempts : 0,
      lastReview: lastReview && typeof lastReview === "object" ? {
        reviewedAt: lastReview.reviewedAt || null,
        reviewedBy: typeof lastReview.reviewedBy === "string" ? lastReview.reviewedBy : "unknown",
        note: typeof lastReview.note === "string" ? lastReview.note : ""
      } : null
    };
  });
  return NextResponse.json({ orders, count: orders.length, limit: 100 }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const reviewer = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!reviewer) return NextResponse.json({ error: "Super-admin access with recent MFA required." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  let body: { orderId?: unknown; note?: unknown };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const orderId = typeof body.orderId === "string" ? body.orderId : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!ObjectId.isValid(orderId) || new ObjectId(orderId).toString() !== orderId) {
    return NextResponse.json({ error: "A valid order ID is required." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (note.length < 10 || note.length > 1000) {
    return NextResponse.json({ error: "Review notes must contain 10–1000 characters." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
  const now = new Date();
  const auditEntry: PaymentExpiryReviewAuditEntry = {
    reviewedAt: now,
    reviewedBy: reviewer.email || "super-admin",
    note
  };
  const result = await db.collection<PaymentExpiryReviewOrder>("orders").updateOne({
    _id: new ObjectId(orderId),
    "payment.expiryReviewRequired": true,
    status: "pending_payment",
    inventoryRestored: { $ne: true },
    "payment.status": { $ne: "paid" }
  }, [
    {
      $set: {
        // Atomic pipeline append avoids unsafe casts around MongoDB's dotted-path
        // $push typing while preserving concurrent audit entries.
        "payment.expiryReviewAudit": {
          $concatArrays: [
            { $ifNull: ["$payment.expiryReviewAudit", []] },
            [auditEntry]
          ]
        },
        updatedAt: now
      }
    }
  ]);
  if (result.modifiedCount !== 1) {
    return NextResponse.json({ error: "Order is no longer eligible for this review. Refresh the queue and verify its current payment state." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({
    ok: true,
    message: "Review note recorded. Payment status remains unresolved; inventory and order status were not changed."
  }, { headers: { "Cache-Control": "no-store" } });
}
