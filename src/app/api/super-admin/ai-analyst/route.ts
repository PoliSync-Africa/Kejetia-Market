import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { isAnalyticsPeriod, utcRange } from "@/lib/marketplace-analytics";

export const dynamic = "force-dynamic";
type MetricRow = { _id: string; count: number };
type PageRow = { _id: string; views: number };
type GeminiPayload = { candidates?: { content?: { parts?: { text?: string }[] } }[] };

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > 4096) {
    return NextResponse.json({ error: "Request body must not exceed 4 KB." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Request body could not be read." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (Buffer.byteLength(rawBody, "utf8") > 4096) {
    return NextResponse.json({ error: "Request body must not exceed 4 KB." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Provide a valid JSON request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody as Record<string, unknown>;
  if (Object.keys(body).some(key => key !== "period")) {
    return NextResponse.json({ error: "Unsupported request field." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  let period = "weekly";
  if (Object.prototype.hasOwnProperty.call(body, "period")) {
    if (!isAnalyticsPeriod(body.period)) {
      return NextResponse.json({ error: "Unsupported analytics period." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    period = body.period;
  }
  const { from, to } = utcRange(period);
  const db = await getDatabase();
  const events = db.collection("marketplace_analytics_events");
  const range = { createdAt: { $gte: from, $lte: to } };
  const [eventRows, topPages, paidOrders, activeListings, approvedSellers] = await Promise.all([
    events.aggregate<MetricRow>([{ $match: range }, { $group: { _id: "$event", count: { $sum: 1 } } }]).toArray(),
    events.aggregate<PageRow>([{ $match: { ...range, event: "page_view" } }, { $group: { _id: "$path", views: { $sum: 1 } } }, { $sort: { views: -1 } }, { $limit: 5 }]).toArray(),
    db.collection("orders").countDocuments({ createdAt: range.createdAt, status: { $in: ["paid", "processing", "packed", "shipped", "out_for_delivery", "partially_fulfilled", "delivered"] } }),
    db.collection("products").countDocuments({ status: "active" }),
    db.collection("seller_profiles").countDocuments({ status: "approved" })
  ]);
  const metrics = Object.fromEntries(eventRows.map(row => [row._id, row.count]));
  const pageViews = metrics.page_view || 0;
  const visitors = await events.distinct("visitorKey", range);
  const cartAdds = metrics.add_to_cart || 0, checkouts = metrics.begin_checkout || 0, purchases = metrics.purchase || 0;
  const insights: { severity: string; title: string; explanation: string; recommendation: string }[] = [];
  if (!pageViews) insights.push({ severity: "info", title: "Analytics baseline not available", explanation: "No consented first-party page-view events exist for this period. This is not evidence of zero visitors; consent may not have been granted or tracking may not yet be receiving traffic.", recommendation: "Verify the consent banner, test an opted-in browser, and allow data collection before interpreting traffic." });
  else {
    if (cartAdds > 0 && checkouts === 0) insights.push({ severity: "warning", title: "Cart-to-checkout signal is missing", explanation: "Cart-add events exist but no checkout-start events were recorded in this period.", recommendation: "Check checkout tracking and review the cart-to-checkout journey before concluding that shoppers are abandoning carts." });
    if (checkouts > 0 && purchases === 0) insights.push({ severity: "warning", title: "No tracked purchases after checkout starts", explanation: "Checkout-start events were recorded but no purchase events were collected. Tracking gaps can cause this pattern.", recommendation: "Validate provider-confirmed purchase event instrumentation and compare it with paid-order records." });
    if (visitors.length > 0 && pageViews / visitors.length > 8) insights.push({ severity: "info", title: "High browsing depth", explanation: "The observed average page views per consenting visitor exceeds eight in this period.", recommendation: "Review top pages and navigation paths to see whether product discovery is working as intended." });
    if (insights.length === 0) insights.push({ severity: "positive", title: "No threshold-based anomaly identified", explanation: "The available aggregated signals did not trigger the current basic rules. This is not a guarantee that the marketplace has no issues.", recommendation: "Connect Search Console and maintain event coverage for product views, cart, checkout and verified purchases to improve insight quality." });
  }
  const result = { generatedAt: new Date().toISOString(), period, range: { from: from.toISOString(), to: to.toISOString() }, evidence: { consentedVisitors: visitors.length, pageViews, productViews: metrics.product_view || 0, searches: metrics.search || 0, addToCart: cartAdds, checkoutStarts: checkouts, trackedPurchases: purchases, paidOrders, activeListings, approvedSellers, topPages: topPages.map(row => ({ path: row._id, views: row.views })) }, insights, limitations: ["Insights are rule-based and derived from current aggregated records; they are not forecasts.", "Purchase conversion may be understated until a verified purchase event is wired into the payment-success flow.", "No personal data is sent to an external AI provider by this endpoint."] };
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(process.env.GEMINI_ASSISTANT_MODEL || "gemini-3.5-flash-lite") + ":generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: "You are Kejetia Market's analytics assistant. Analyze only this JSON evidence. Never invent metrics, imply correlation is causation, or state missing data is zero activity. Return concise recommendations and explicitly note tracking limitations. JSON evidence: " + JSON.stringify(result.evidence) }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 700 } }),
        cache: "no-store", signal: AbortSignal.timeout(12000)
      });
      const payload: GeminiPayload = await response.json();
      const text = payload.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("\n").trim();
      if (response.ok && text) {
        await db.collection("admin_audit_log").insertOne({
          actorId: admin._id,
          actorType: "super_admin",
          action: "analytics_ai_analysis_generated",
          targetType: "analytics_analysis",
          targetId: result.generatedAt,
          period,
          analystMode: "gemini_with_aggregated_data",
          createdAt: new Date()
        });
        return NextResponse.json({ ...result, aiSummary: text, analystMode: "gemini_with_aggregated_data" }, { headers: { "Cache-Control": "no-store" } });
      }
    } catch { /* Fall back to deterministic evidence-based insights. */ }
  }
  await db.collection("admin_audit_log").insertOne({
    actorId: admin._id,
    actorType: "super_admin",
    action: "analytics_ai_analysis_generated",
    targetType: "analytics_analysis",
    targetId: result.generatedAt,
    period,
    analystMode: "rule_based",
    createdAt: new Date()
  });
  return NextResponse.json({ ...result, analystMode: "rule_based", aiSummary: "Using deterministic insights from the current aggregated metrics. Configure GEMINI_API_KEY to enable an additional model-generated summary." }, { headers: { "Cache-Control": "no-store" } });
}
