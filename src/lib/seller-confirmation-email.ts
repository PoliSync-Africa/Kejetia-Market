import { escapeHtml, sendBrevoEmail } from "@/lib/brevo-email";

export async function sendSellerRegistrationConfirmationEmail(to: string, shopName: string) {
  const displayName = shopName.trim() || "your shop";
  const safeShopName = escapeHtml(displayName);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://kejetiaonlinemall.com").replace(/\/+$/, "");
  const safeSiteUrl = escapeHtml(siteUrl);
  const year = new Date().getFullYear();
  const textContent = [
    "Welcome to Kejetia Market Online Shopping Mall!",
    "",
    "Hi " + displayName + ",",
    "",
    "Your shop has been successfully created.",
    "Average review time: 5 business days.",
    "",
    "Your seller profile is now awaiting verification. You can publish products after Kejetia Market approves your seller account.",
    "",
    "You’re receiving this email because you registered as a seller with Kejetia Market.",
    "",
    "© " + year + " Kejetia Market Online Shopping Mall · Seller Centre: " + siteUrl + "/seller/register"
  ].join("\n");
  const htmlContent = '<div style="margin:0;padding:32px 12px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#172033"><div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e7eaf0;border-radius:16px;overflow:hidden"><div style="padding:28px 32px;background:#f97316;color:#ffffff"><div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase">KEJETIA MARKET</div><h1 style="margin:10px 0 0;font-size:25px;line-height:1.25">Welcome to Kejetia Market Online Shopping Mall!</h1></div><div style="padding:32px"><p style="margin:0 0 16px;font-size:16px">Hi <strong>' + safeShopName + '</strong>,</p><p style="margin:0 0 20px;font-size:16px;line-height:1.65">Your shop has been successfully created.</p><div style="padding:18px 20px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;margin:0 0 22px"><div style="font-size:13px;color:#9a3412;font-weight:700;text-transform:uppercase;letter-spacing:.6px">Average review time</div><div style="margin-top:6px;font-size:22px;font-weight:800;color:#9a3412">5 business days</div></div><p style="font-size:14px;line-height:1.7;color:#475569">Your seller profile is awaiting verification. You can publish products after Kejetia Market approves your seller account.</p><p style="font-size:14px;line-height:1.7;color:#475569">You’re receiving this email because you registered as a seller with Kejetia Market.</p><p style="margin:26px 0 0"><a href="' + safeSiteUrl + '/seller/register" style="display:inline-block;padding:12px 18px;background:#f97316;border-radius:9px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700">Visit Seller Centre</a></p></div><div style="padding:18px 32px;border-top:1px solid #e7eaf0;font-size:12px;line-height:1.65;color:#64748b">© ' + year + ' Kejetia Market Online Shopping Mall · <a href="' + safeSiteUrl + '/seller/register" style="color:#c2410c;text-decoration:underline">Seller Centre</a></div></div></div>';
  await sendBrevoEmail({ to, subject: "Welcome to Kejetia Market — your shop registration is received", textContent, htmlContent });
}
