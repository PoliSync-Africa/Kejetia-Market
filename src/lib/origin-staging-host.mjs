const PREVIEW_HOST_PATTERN = /^kejetia-market-pr-\d+\.onrender\.com$/;

function normalizeHostname(value, allowPort = false) {
  if (typeof value !== "string") return null;

  const candidate = value.trim().toLowerCase();
  const pattern = allowPort
    ? /^([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?$/
    : /^([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)$/;
  const match = candidate.match(pattern);
  if (!match) return null;

  const hostname = match[1];
  if (hostname.includes("..") || (match[2] && (Number(match[2]) < 1 || Number(match[2]) > 65535))) return null;
  return hostname;
}

/**
 * Return this Render service's preview hostname only when Render identifies it
 * as an exact Kejetia PR preview service. Production and public custom domains
 * intentionally never qualify.
 */
export function getDirectPreviewHostname(renderExternalHostname) {
  const hostname = normalizeHostname(renderExternalHostname);
  return hostname && PREVIEW_HOST_PATTERN.test(hostname) ? hostname : null;
}

/**
 * A preview bypass is valid only when the running service's Render-provided
 * hostname is itself a preview hostname, and a request host exactly matches it.
 * A caller cannot create a bypass by spoofing Host on the production service.
 */
export function isDirectPreviewRequest({
  requestHost,
  nextUrlHostname,
  renderExternalHostname,
}) {
  const previewHostname = getDirectPreviewHostname(renderExternalHostname);
  if (!previewHostname) return false;

  return (
    normalizeHostname(requestHost, true) === previewHostname ||
    normalizeHostname(nextUrlHostname) === previewHostname
  );
}
