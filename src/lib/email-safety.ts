const PR381_PREVIEW_SERVICE_ID = "srv-dbrujpmq1p3s73e7ditg";
export const PR381_PREVIEW_BASE_URL = "https://kejetia-market-pr-381.onrender.com";

export function isPr381PreviewEnvironment(): boolean {
  return process.env.RENDER_SERVICE_ID === PR381_PREVIEW_SERVICE_ID;
}

export class PreviewEmailDeliverySuppressedError extends Error {
  constructor() {
    super("Email delivery is disabled for this preview recipient.");
    this.name = "PreviewEmailDeliverySuppressedError";
  }
}

/**
 * Preview email delivery is closed by default. To permit a controlled test,
 * configure PR381_PREVIEW_EMAIL_ALLOWLIST with exact comma-separated test
 * addresses. Never populate this with customer addresses.
 */
export function isPreviewEmailRecipientAllowed(to: string): boolean {
  if (!isPr381PreviewEnvironment()) return true;
  const recipient = to.trim().toLowerCase();
  if (!recipient) return false;

  const allowed = (process.env.PR381_PREVIEW_EMAIL_ALLOWLIST || "")
    .split(",")
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);

  return allowed.includes(recipient);
}

export function getEmailBaseUrl(kind: "app" | "site" = "app"): string {
  if (isPr381PreviewEnvironment()) return PR381_PREVIEW_BASE_URL;

  const configured = kind === "site"
    ? process.env.NEXT_PUBLIC_SITE_URL
    : process.env.NEXT_PUBLIC_APP_URL;
  return (configured || "https://kejetiaonlinemall.com").replace(/\/+$/, "");
}

export function rewritePreviewEmailLinks(content: string): string {
  if (!isPr381PreviewEnvironment()) return content;

  return content
    .replace(/https?:\/\/(?:www\.)?kejetiaonlinemall\.com/gi, PR381_PREVIEW_BASE_URL)
    .replace(/https?:\/\/kejetia-market\.onrender\.com/gi, PR381_PREVIEW_BASE_URL);
}
