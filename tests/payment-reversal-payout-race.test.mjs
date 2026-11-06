import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const confirmation = read("../src/app/api/orders/[id]/confirm-delivery/route.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");

test("buyer confirmation and sale-ledger eligibility commit in the same MongoDB transaction", () => {
  const transactionStart = confirmation.indexOf("await session.withTransaction");
  const orderWrite = confirmation.indexOf("updateResult = await orders.updateOne", transactionStart);
  const ledgerWrite = confirmation.indexOf('collection<DeliveryConfirmationLedger>("financial_ledger").updateOne', orderWrite);
  const transactionEnd = confirmation.indexOf("});", ledgerWrite);
  assert.ok(transactionStart >= 0, "confirmation must use a transaction");
  assert.ok(orderWrite > transactionStart, "order eligibility update is inside the transaction");
  assert.ok(ledgerWrite > orderWrite && transactionEnd > ledgerWrite,
    "ledger eligibility update must be inside the same transaction as the order update");
  assert.match(confirmation.slice(orderWrite, ledgerWrite), /updatedAt: order\.updatedAt/);
  assert.match(confirmation.slice(ledgerWrite, transactionEnd), /upsert: true, session/);
});

test("idempotent ledger repair is guarded by an order revision and reversal check", () => {
  const syncStart = confirmation.indexOf("await syncSession.withTransaction");
  const reversalCheck = confirmation.indexOf('collection("payment_reconciliation").findOne', syncStart);
  const orderGuard = confirmation.indexOf("orders.updateOne(", syncStart);
  const ledgerWrite = confirmation.indexOf('collection("financial_ledger").updateOne', orderGuard);
  const transactionEnd = confirmation.indexOf("});", ledgerWrite);
  assert.ok(syncStart >= 0 && reversalCheck > syncStart, "idempotent repair checks reversals inside a transaction");
  assert.ok(orderGuard > reversalCheck, "repair conditionally writes the order revision");
  assert.ok(ledgerWrite > orderGuard && transactionEnd > ledgerWrite, "ledger repair commits with the order revision");
  assert.match(confirmation.slice(orderGuard, ledgerWrite), /updatedAt: order\.updatedAt/);
  assert.match(confirmation.slice(ledgerWrite, transactionEnd), /upsert: true, session: syncSession/);
});

test("verified Paystack reversal invalidates stale confirmations and holds eligible payouts", () => {
  const reversalHandler = webhook.indexOf('if (terminalStatus === "reversed" && matchedOrder?.payment?.status === "paid")');
  assert.ok(reversalHandler >= 0, "paid orders with verified reversals need a dedicated hold path");
  const handler = webhook.slice(reversalHandler, webhook.indexOf("if (matchedOrder) {\n      const orderId", reversalHandler));
  assert.match(handler, /updatedAt: detectedAt/);
  assert.match(webhook, /"payment\.status": 1/);
  assert.match(handler, /matchedOrder\?\.payment\?\.status === "paid"/);
  assert.match(handler, /financial\.sellerPayoutStatus.*held_pending_manual_review/);
  assert.match(handler, /financial\.sellerPayoutEligibleAt/);
  assert.match(handler, /financial\.itemAllocations\.\$\[allocation\]\.payoutEligibleAt/);
  assert.match(handler, /financial\.allocations\.items\.\$\[allocation\]\.payoutEligibleAt/);
  assert.match(handler, /financial_ledger/);
  assert.match(handler, /sellerPayoutStatus: "held_pending_manual_review"/);
  assert.match(handler, /eligible_pending_settlement/);
  assert.match(handler, /held_pending_delivery_confirmation/);
  const transactionStart = handler.indexOf("await holdSession.withTransaction");
  const orderWrite = handler.indexOf('collection("orders").updateOne', transactionStart);
  const ledgerWrite = handler.indexOf('collection("financial_ledger").updateOne', orderWrite);
  const payoutLedgerSync = handler.indexOf("holdSellerPayoutsForManualReview(db, matchedOrder._id, detectedAt, holdSession)", ledgerWrite);
  const transactionEnd = handler.indexOf("});", ledgerWrite);
  assert.ok(transactionStart >= 0 && orderWrite > transactionStart, "reversal order hold runs transactionally");
  assert.ok(ledgerWrite > orderWrite && transactionEnd > ledgerWrite,
    "order and ledger holds commit together");
  assert.ok(payoutLedgerSync > ledgerWrite && transactionEnd > payoutLedgerSync,
    "seller payout records and reversal audit are synchronized in the same transaction");
  assert.match(handler.slice(orderWrite, ledgerWrite), /session: holdSession/);
  assert.match(handler.slice(ledgerWrite, payoutLedgerSync), /session: holdSession/);
  assert.match(webhook, /import \{ holdSellerPayoutsForManualReview \} from "@\/lib\/seller-payout-accounting"/);
});

test("confirmation rejects a stale order revision after concurrent reversal handling", () => {
  assert.match(confirmation, /updatedAt: order\.updatedAt \?\? null/);
  assert.match(confirmation, /session\.withTransaction/);
  assert.match(confirmation, /Delivery confirmation transaction failed/);
});
