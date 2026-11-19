import { escapeHtml, sendBrevoEmail } from "@/lib/brevo-email";

export async function sendVendorRegistrationConfirmationEmail(to: string, shopName: string) {
  const displayName = shopName.trim() || "your shop";
  const safeShopName = escapeHtml(displayName);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://kejetiaonlinemall.com").replace(/\/+$/, "");
  const safeSiteUrl = escapeHtml(siteUrl);
  const year = new Date().getFullYear();
  const textContent = [
    "Welcome to Kejetia Online Mall!",
    "",
    "Hi " + displayName + ",",
    "",
    "Your vendor account has been created successfully.",
    "Your account status: Pending review.",
    "",
    "Your vendor profile is now awaiting verification. You can publish products after Kejetia Online Mall approves your vendor account.",
    "",
    "You’re receiving this email because you registered as a vendor with Kejetia Online Mall.",
    "",
    "© " + year + " Kejetia Online Mall · Vendor Centre: " + siteUrl + "/vendor/register"
  ].join("\n");
  const htmlContent = '<div style="margin:0;padding:32px 12px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#172033"><div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e7eaf0;border-radius:16px;overflow:hidden"><div style="padding:28px 32px;background:#ff6a00;color:#171717"><div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase">KEJETIA MARKET</div><h1 style="margin:10px 0 0;font-size:25px;line-height:1.25">Welcome to Kejetia Online Mall!</h1></div><div style="padding:32px"><p style="margin:0 0 16px;font-size:16px">Hi <strong>' + safeShopName + '</strong>,</p><p style="margin:0 0 20px;font-size:16px;line-height:1.65">Your shop has been successfully created.</p><div style="padding:18px 20px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;margin:0 0 22px"><div style="font-size:13px;color:#9a3412;font-weight:700;text-transform:uppercase;letter-spacing:.6px">Average review time</div><div style="margin-top:6px;font-size:22px;font-weight:800;color:#9a3412">5 business days</div></div><p style="font-size:14px;line-height:1.7;color:#475569">Your vendor profile is awaiting verification. You can publish products after Kejetia Online Mall approves your vendor account.</p><p style="font-size:14px;line-height:1.7;color:#475569">You’re receiving this email because you registered as a vendor with Kejetia Online Mall.</p><p style="margin:26px 0 0"><a href="' + safeSiteUrl + '/vendor/register" style="display:inline-block;padding:12px 18px;background:#c44700;border-radius:9px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700">Visit Vendor Centre</a></p></div><div style="padding:18px 32px;border-top:1px solid #e7eaf0;font-size:12px;line-height:1.65;color:#64748b">© ' + year + ' Kejetia Online Mall · <a href="' + safeSiteUrl + '/vendor/register" style="color:#c44700;text-decoration:underline">Vendor Centre</a></div></div></div>';
  await sendBrevoEmail({ to, subject: "Welcome to Kejetia Online Mall — your vendor account has been created", textContent, htmlContent });
}
