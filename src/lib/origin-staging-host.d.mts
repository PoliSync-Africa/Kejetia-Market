export interface DirectPreviewRequest {
  requestHost?: string | null;
  nextUrlHostname?: string | null;
  renderExternalHostname?: string | null;
}

export function getDirectPreviewHostname(
  renderExternalHostname: string | undefined | null,
): string | null;

export function isDirectPreviewRequest(
  request: DirectPreviewRequest,
): boolean;
