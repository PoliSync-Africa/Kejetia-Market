import { escapeHtml, sendBrevoEmail } from "@/lib/brevo-email";

export type WelcomeAccountType = "customer" | "vendor" | "business";

export async function sendAccountWelcomeEmail(
  to: string,
  firstName: string,
  accountType: WelcomeAccountType,
  nextStep: string,
) {
  const name = firstName.trim().split(/\s+/)[0] || "there";
  const label = accountType === "vendor" ? "vendor" : accountType === "business" ? "business" : "customer";
  const safeName = escapeHtml(name);
  const safeNextStep = escapeHtml(nextStep);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://kejetiaonlinemall.com").replace(/\/+$/, "");
  const textContent = [
    "Welcome to Kejetia Online Mall!",
    "",
    "Hello " + name + ",",
    "",
    "Your " + label + " account has been created successfully.",
    "Next step: " + nextStep,
    "",
    "Keep your account secure: use a strong, unique password and never share your password or OTP with anyone. Use only official Kejetia Online Mall links and contact our support team if you notice suspicious activity.",
    "",
    "We take your account security seriously. These precautions help protect your account, though no online service can guarantee absolute security.",
    "",
    "You can access Kejetia Online Mall at " + siteUrl + " and install it from your browser when the install option is available for your device.",
    "",
    "Kind regards,",
    "Kejetia Online Mall Support Team"
  ].join("\n");
  const htmlContent = '<div style="margin:0;padding:28px 12px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#172033"><div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e7eaf0;border-radius:14px;overflow:hidden"><header style="padding:24px;background:#ff6a00;color:#171717"><p style="margin:0;font-size:12px;font-weight:700;letter-spacing:1px">KEJETIA ONLINE MALL</p><h1 style="margin:8px 0 0;font-size:24px">Welcome to Kejetia Online Mall!</h1></header><main style="padding:28px"><p>Hello <strong>' + safeName + '</strong>,</p><p>Your <strong>' + label + ' account</strong> has been created successfully.</p><p><strong>Next step:</strong> ' + safeNextStep + '</p><h2 style="font-size:17px">Keep your account secure</h2><ul><li>Use a strong, unique password.</li><li>Never share your password or OTP with anyone.</li><li>Use only official Kejetia Online Mall links.</li><li>Contact support if you notice suspicious activity.</li></ul><p style="font-size:14px;color:#475569">We take your account security seriously. These precautions help protect your account, but no online service can guarantee absolute security.</p><p>You can visit <a href="' + escapeHtml(siteUrl) + '" style="color:#c44700">Kejetia Online Mall</a> and install it from your browser when the option is available for your device.</p><p>Kind regards,<br/><strong>Kejetia Online Mall Support Team</strong></p></main></div></div>';
  await sendBrevoEmail({ to, subject: "Welcome to Kejetia Online Mall — your " + label + " account is ready", textContent, htmlContent });
}
