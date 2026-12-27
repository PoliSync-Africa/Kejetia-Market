import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { toPublicProduct } from "@/lib/public-product";

export const dynamic = "force-dynamic";

const ALLOWED_BUSINESS_TYPES = ["retail", "wholesale", "suppliers", "manufacturers"];

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Product details require the catalogue database." }, { status: 503 });

  try {
    const db = await getDatabase();
    const product = await db.collection("products").findOne({ _id: new ObjectId(id), status: "active" });
    if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });

    const rawSellerId = typeof product.sellerId === "string" ? product.sellerId : String(product.sellerId || "");
    const sellerIdObject = ObjectId.isValid(rawSellerId) ? new ObjectId(rawSellerId) : null;
    if (!sellerIdObject) return NextResponse.json({ error: "Product not found." }, { status: 404 });

    if (product.sellerMode === "personal" || product.sellerMode === "shop") {
      const [owner, shopProfile] = await Promise.all([
        db.collection("users").findOne({
          _id: sellerIdObject,
          $or: [{ role: "buyer" }, { role: "seller", sellerStatus: { $nin: ["approved", "suspended"] } }],
          sellerStatus: { $ne: "suspended" },
          disabledAt: null,
          suspendedAt: null,
          "accountGovernance.status": { $ne: "suspended" }
        }, { projection: { _id: 1, role: 1, phone: 1, sellerStatus: 1 } }),
        db.collection("marketplace_seller_profiles").findOne(
          { userId: sellerIdObject },
          { projection: { storeName: 1, phone: 1, whatsappPhone: 1, region: 1, townCity: 1 } }
        )
      ]);
      if (!owner) return NextResponse.json({ error: "Product not found." }, { status: 404 });
      const storeName = product.sellerMode === "shop"
        ? (typeof product.storeName === "string" && product.storeName.trim()
          ? product.storeName.trim()
          : (typeof shopProfile?.storeName === "string" ? shopProfile.storeName.trim() : ""))
        : "";
      const sellerDisplayName = storeName || (typeof product.sellerName === "string" && product.sellerName.trim() ? product.sellerName.trim() : "Kejetia member");
      const publicItem = toPublicProduct(product, { seller: sellerDisplayName, storeName, sellerStoreName: storeName, sellerBusinessVerified: false });
      const phone = typeof product.sellerPhone === "string" && product.sellerPhone.trim()
        ? product.sellerPhone.trim()
        : (typeof shopProfile?.phone === "string" && shopProfile.phone.trim() ? shopProfile.phone.trim() : (typeof owner.phone === "string" ? owner.phone.trim() : ""));
      const whatsappPhone = typeof product.sellerWhatsappPhone === "string" && product.sellerWhatsappPhone.trim()
        ? product.sellerWhatsappPhone.trim()
        : (product.sellerMode === "shop" && typeof shopProfile?.whatsappPhone === "string" ? shopProfile.whatsappPhone.trim() : "");
      return NextResponse.json({
        item: publicItem,
        vendorContact: { phone, whatsappPhone, whatsappSameAsPhone: false },
        sellerLocation: {
          region: typeof product.sellerRegion === "string" ? product.sellerRegion : shopProfile?.region || "",
          townCity: typeof product.sellerTownCity === "string" ? product.sellerTownCity : shopProfile?.townCity || ""
        }
      }, { headers: { "Cache-Control": "no-store" } });
    }

    const [sellerProfile, sellerUser] = await Promise.all([
      db.collection("seller_profiles").findOne(
        { status: "approved", $or: [{ userId: rawSellerId }, { userId: sellerIdObject }] },
        { projection: { status: 1, storeName: 1, publishStoreName: 1, userId: 1, businessType: 1, phone: 1, whatsappPhone: 1, whatsappSameAsPhone: 1, vendorSubscription: 1 } },
      ),
      db.collection("users").findOne(
        { _id: sellerIdObject, role: "seller", sellerStatus: "approved" },
        { projection: { _id: 1, businessVerified: 1, phone: 1 } },
      ),
    ]);

    // Direct product URLs must enforce the same seller eligibility as the public catalogue.
    if (!sellerUser || !sellerProfile || sellerProfile.status !== "approved" || !ALLOWED_BUSINESS_TYPES.includes(String(sellerProfile.businessType || ""))) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const subscription = sellerProfile.vendorSubscription;
    const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
    if (!periodEnd || periodEnd <= new Date() || !["trial", "active"].includes(String(subscription?.status || ""))) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
    const publishStoreName = sellerProfile.publishStoreName === true && typeof sellerProfile.storeName === "string";
    const storeName = publishStoreName ? sellerProfile.storeName.trim() : "";
    const publicItem = toPublicProduct(product, {
      seller: storeName,
      storeName,
      sellerStoreName: storeName,
      sellerBusinessVerified: sellerUser.businessVerified === true,
    });
    const phone = typeof sellerProfile.phone === "string" && sellerProfile.phone.trim()
      ? sellerProfile.phone.trim()
      : (typeof sellerUser.phone === "string" ? sellerUser.phone.trim() : "");
    const whatsappSameAsPhone = sellerProfile.whatsappSameAsPhone !== false;
    const whatsappPhone = typeof sellerProfile.whatsappPhone === "string" && sellerProfile.whatsappPhone.trim()
      ? sellerProfile.whatsappPhone.trim()
      : (whatsappSameAsPhone ? phone : "");
    return NextResponse.json({
      item: publicItem,
      vendorContact: { phone, whatsappPhone, whatsappSameAsPhone }
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The product catalogue is temporarily unavailable." }, { status: 503 });
  }
}
