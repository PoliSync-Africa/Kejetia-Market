import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { isSupportedPaystackGhanaBank } from "@/lib/paystack-banks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const MOBILE_MONEY_PROVIDERS = ["MTN Mobile Money", "Telecel Cash", "AT Money"];
const ACTIVE_DISPUTE_STATES = ["open", "pending", "under_review", "escalated"];

function getEncryptionKey() {
  const encoded = process.env.SELLER_PAYOUT_ENCRYPTION_KEY;
  if (!encoded) return null;
  const key = Buffer.from(encoded, "base64");
  return key.length === 32 && key.toString("base64") === encoded ? key : null;
}

function encryptPayoutDetails(value: { accountHolderName: string; accountNumber: string; bankName?: string }, key: Buffer, userId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(userId, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };
}

function decryptPayoutDetails(encrypted: { iv: string; tag: string; ciphertext: string }, key: Buffer, userId: string) {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(encrypted.iv, "base64"));
  decipher.setAAD(Buffer.from(userId, "utf8"));
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final()
  ]).toString("utf8");
  const details = JSON.parse(plaintext) as { accountHolderName?: unknown; bankName?: unknown };
  return {
    ...(typeof details.accountHolderName === "string" ? { accountHolderName: details.accountHolderName } : {}),
    ...(typeof details.bankName === "string" ? { bankName: details.bankName } : {})
  };
}

function maskAccountNumber(last4: string) {
  return `•••• ${last4}`;
}

function normalizeMobileNumber(value: string) {
  return value.replace(/[\s()-]/g, "");
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403, headers: NO_STORE });
  }

  const db = await getDatabase();
  const [account, totals] = await Promise.all([
    db.collection("seller_payout_accounts").findOne(
      { userId: user._id },
      { projection: { method: 1, provider: 1, bankCode: 1, accountNumberLast4: 1, encryptedDetails: 1, status: 1, createdAt: 1, updatedAt: 1 } }
    ),
    db.collection("orders").aggregate([
      { $match: { "payment.status": "paid", currency: "GHS", status: { $nin: ["cancelled", "refunded"] } } },
      {
        $lookup: {
          from: "payment_reconciliation",
          let: { paymentReference: "$payment.reference", paymentProvider: "$payment.provider" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$reference", "$paymentReference"] },
                    { $eq: ["$provider", "$paymentProvider"] },
                    {
                      $or: [
                        { $eq: ["$reversalAfterOrderPaid", true] },
                        { $eq: ["$reason", "webhook_verified_terminal_status_reversed"] },
                        { $in: ["reversed", { $ifNull: ["$observations.status", []] }] }
                      ]
                    }
                  ]
                }
              }
            },
            { $limit: 1 },
            { $project: { _id: 1 } }
          ],
          as: "verifiedReversal"
        }
      },
      { $set: { hasVerifiedPaymentReversal: { $gt: [{ $size: "$verifiedReversal" }, 0] } } },
      {
        $set: {
          payoutAllocations: {
            $cond: [
              {
                $and: [
                  { $isArray: "$financial.itemAllocations" },
                  { $gt: [{ $size: "$financial.itemAllocations" }, 0] }
                ]
              },
              "$financial.itemAllocations",
              {
                $cond: [
                  { $isArray: "$financial.allocations.items" },
                  "$financial.allocations.items",
                  []
                ]
              }
            ]
          }
        }
      },
      { $unwind: "$payoutAllocations" },
      { $match: { "payoutAllocations.sellerId": user._id.toString() } },
      {
        $group: {
          _id: null,
          eligibleBalance: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$payoutAllocations.payoutStatus", "eligible_pending_settlement"] },
                    { $ne: ["$hasVerifiedPaymentReversal", true] },
                    { $not: [{ $in: ["$dispute.status", ACTIVE_DISPUTE_STATES] }] },
                    { $not: [{ $in: ["$disputeStatus", ACTIVE_DISPUTE_STATES] }] }
                  ]
                },
                { $convert: { input: "$payoutAllocations.sellerNet", to: "double", onError: 0, onNull: 0 } },
                0
              ]
            }
          },
          heldBalance: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $not: [{ $in: ["$payoutAllocations.payoutStatus", ["released", "transferred", "cancelled"]] }] },
                    {
                      $or: [
                        { $ne: ["$payoutAllocations.payoutStatus", "eligible_pending_settlement"] },
                        { $in: ["$dispute.status", ACTIVE_DISPUTE_STATES] },
                        { $in: ["$disputeStatus", ACTIVE_DISPUTE_STATES] },
                        { $eq: ["$hasVerifiedPaymentReversal", true] }
                      ]
                    }
                  ]
                },
                { $convert: { input: "$payoutAllocations.sellerNet", to: "double", onError: 0, onNull: 0 } },
                0
              ]
            }
          },
          settledAmount: {
            $sum: {
              $cond: [
                { $in: ["$payoutAllocations.payoutStatus", ["released", "transferred"]] },
                { $convert: { input: "$payoutAllocations.sellerNet", to: "double", onError: 0, onNull: 0 } },
                0
              ]
            }
          }
        }
      }
    ]).toArray()
  ]);

  const balance = totals[0] || { eligibleBalance: 0, heldBalance: 0, settledAmount: 0 };
  let protectedDetails: { accountHolderName?: string; bankName?: string } | null = null;
  const encryptionKey = getEncryptionKey();
  if (account?.encryptedDetails && encryptionKey) {
    try {
      protectedDetails = decryptPayoutDetails(account.encryptedDetails, encryptionKey, user._id.toString());
    } catch {
      protectedDetails = null;
    }
  }
  const accountView = account ? {
    method: account.method,
    provider: account.provider,
    ...(typeof account.bankCode === "string" && account.bankCode ? { bankCode: account.bankCode } : {}),
    ...(protectedDetails?.bankName ? { bankName: protectedDetails.bankName } : {}),
    ...(protectedDetails?.accountHolderName ? { accountHolderName: protectedDetails.accountHolderName } : {}),
    accountNumberMasked: maskAccountNumber(String(account.accountNumberLast4 || "••••")),
    status: account.status,
    updatedAt: account.updatedAt
  } : null;

  return NextResponse.json({
    currency: "GHS",
    balance: {
      eligibleBalance: Math.round(Number(balance.eligibleBalance || 0) * 100) / 100,
      heldBalance: Math.round(Number(balance.heldBalance || 0) * 100) / 100,
      settledAmount: Math.round(Number(balance.settledAmount || 0) * 100) / 100,
      note: "Eligible balance is awaiting separate Super Admin settlement authorization. It is not a withdrawal or transfer."
    },
    payoutAccount: accountView,
    supportedMobileMoneyProviders: MOBILE_MONEY_PROVIDERS
  }, { headers: NO_STORE });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403, headers: NO_STORE });
  }

  const parsedBody = await readJsonObjectLimited(request, 4 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid payout account details." }, { status: 400, headers: NO_STORE });
  }
  const body = parsedBody.value;

  const method = body.method === "mobile_money" || body.method === "bank" ? body.method : "";
  const provider = method === "bank" ? "Bank transfer" : typeof body.provider === "string" ? body.provider.trim() : "";
  const bankName = typeof body.bankName === "string" ? body.bankName.trim().slice(0, 100) : "";
  const bankCode = typeof body.bankCode === "string" ? body.bankCode.trim().slice(0, 40) : "";
  const accountHolderName = typeof body.accountHolderName === "string" ? body.accountHolderName.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  const rawAccountNumber = typeof body.accountNumber === "string" ? body.accountNumber.trim() : "";
  const accountNumber = method === "mobile_money" ? normalizeMobileNumber(rawAccountNumber) : rawAccountNumber.replace(/\s/g, "");

  if (!method || accountHolderName.length < 2 || accountHolderName.length > 120 || /[<>\u0000-\u001f]/.test(accountHolderName)) {
    return NextResponse.json({ error: "Enter a valid payout method and account holder name." }, { status: 400, headers: NO_STORE });
  }
  if (method === "mobile_money" && (!MOBILE_MONEY_PROVIDERS.includes(provider) || !/^(?:0\d{9}|\+233\d{9})$/.test(accountNumber))) {
    return NextResponse.json({ error: "Choose a supported Ghana mobile-money network and enter a valid Ghana mobile number." }, { status: 400, headers: NO_STORE });
  }
  if (method === "bank" && (!bankName || bankName.length < 2 || bankName.length > 100 || !bankCode || !/^[a-zA-Z0-9][a-zA-Z0-9 -]{3,33}$/.test(accountNumber))) {
    return NextResponse.json({ error: "Choose a supported bank and enter a valid bank account number." }, { status: 400, headers: NO_STORE });
  }
  if (method === "bank") {
    try {
      if (!(await isSupportedPaystackGhanaBank(bankName, bankCode))) {
        return NextResponse.json({ error: "Choose a bank from Paystack's current supported Ghana bank list." }, { status: 400, headers: NO_STORE });
      }
    } catch {
      return NextResponse.json({ error: "Paystack's live bank directory is unavailable. No payout details were saved; try again later." }, { status: 503, headers: NO_STORE });
    }
  }

  const key = getEncryptionKey();
  if (!key) {
    return NextResponse.json({ error: "Payout account security is not configured. Contact Kejetia Market support; no account details were saved." }, { status: 503, headers: NO_STORE });
  }

  const now = new Date();
  const accountNumberLast4 = accountNumber.slice(-4);
  const encryptedDetails = encryptPayoutDetails({
    accountHolderName,
    accountNumber,
    ...(method === "bank" ? { bankName } : {})
  }, key, user._id.toString());
  const client = await getMongoClient();
  const db = await getDatabase();
  await db.collection("seller_payout_accounts").createIndex({ userId: 1 }, { unique: true, name: "uniq_seller_payout_account_user" });
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      await db.collection("seller_payout_accounts").updateOne(
        { userId: user._id },
        {
          $set: {
            userId: user._id,
            method,
            provider,
            ...(method === "bank" ? { bankCode } : { bankCode: "" }),
            accountNumberLast4,
            encryptedDetails,
            status: "pending_verification",
            updatedAt: now
          },
          $setOnInsert: { createdAt: now }
        },
        { upsert: true, session }
      );
      await db.collection("seller_payout_account_events").insertOne({
        action: "seller_payout_account_saved",
        userId: user._id,
        actorId: user._id,
        method,
        provider,
        ...(method === "bank" ? { bankCode } : {}),
        accountNumberLast4,
        status: "pending_verification",
        createdAt: now
      }, { session });
    });
  } catch (error) {
    console.error("Unable to save seller payout account:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Could not safely save payout details. Please try again or contact support." }, { status: 500, headers: NO_STORE });
  } finally {
    await session.endSession();
  }

  return NextResponse.json({
    ok: true,
    status: "pending_verification",
    accountNumberMasked: maskAccountNumber(accountNumberLast4),
    message: "Payout details saved securely and recorded for verification. No payout or transfer was initiated."
  }, { headers: NO_STORE });
}
