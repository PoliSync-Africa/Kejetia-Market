import { escapeHtml, sendBrevoEmail } from "@/lib/brevo-email";

export async function sendVendorRegistrationConfirmationEmail(to: string, firstName: string, shopName: string) {
  const recipientName = firstName.trim().split(/\s+/)[0] || "there";
  const displayShopName = shopName.trim() || "your shop";
  const safeName = escapeHtml(recipientName);
  const safeShopName = escapeHtml(displayShopName);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://kejetiaonlinemall.com").replace(/\/+$/, "");
  const safeSiteUrl = escapeHtml(siteUrl);
  const year = new Date().getFullYear();
  const textContent = [
    "Welcome to Kejetia Online Mall!",
    "",
    "Hello " + recipientName + ",",
    "",
    "Your vendor account has been created successfully.",
    "Shop: " + displayShopName,
    "Account status: Approved.",
    "You can access Vendor Centre now. Each new listing is reviewed separately and becomes public only after listing approval.",
    "",
    "Keep your account secure: use a strong, unique password and never share your password or OTP with anyone.",
    "You can access Kejetia Online Mall at " + siteUrl + " and install it from your browser when the option is available for your device.",
    "",
    "Kind regards,",
    "Kejetia Online Mall Support Team",
    "© " + year + " Kejetia Online Mall"
  ].join("\n");
  const htmlContent = '<div style="margin:0;padding:28px 12px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#172033"><div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e7eaf0;border-radius:14px;overflow:hidden"><header style="padding:24px;background:#F36F21;color:#171717"><p style="margin:0;font-size:12px;font-weight:700;letter-spacing:1px">KEJETIA ONLINE MALL</p><h1 style="margin:8px 0 0;font-size:24px">Welcome to Kejetia Online Mall!</h1></header><main style="padding:28px"><p>Hello <strong>' + safeName + '</strong>,</p><p>Your vendor account has been created successfully.</p><p><strong>Shop:</strong> ' + safeShopName + '</p><p><strong>Account status:</strong> Approved. You can access Vendor Centre now. Each new listing is reviewed separately and becomes public only after listing approval.</p><h2 style="font-size:17px">Keep your account secure</h2><p>Use a strong, unique password and never share your password or OTP with anyone.</p><p>You can visit <a href="' + safeSiteUrl + '" style="color:#F36F21">Kejetia Online Mall</a> and install it from your browser when the option is available for your device.</p><p style="margin:26px 0 0"><a href="' + safeSiteUrl + '" style="display:inline-block;padding:12px 18px;background:#F36F21;border-radius:9px;color:#171717;text-decoration:none;font-size:14px;font-weight:700">Visit Kejetia Online Mall</a></p><p>Kind regards,<br/><strong>Kejetia Online Mall Support Team</strong></p></main><footer style="padding:16px 28px;border-top:1px solid #e7eaf0;font-size:12px;color:#64748b">© ' + year + ' Kejetia Online Mall</footer></div></div>';
  await sendBrevoEmail({ to, subject: "Welcome to Kejetia Online Mall — your vendor account has been created", textContent, htmlContent });
}
