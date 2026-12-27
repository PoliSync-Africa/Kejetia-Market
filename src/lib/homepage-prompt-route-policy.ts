/**
 * The PWA install prompt is currently presented only on the storefront homepage.
 * Keep browser detection and install-event listeners scoped to that route.
 */
export function shouldInitializeHomepagePrompts(pathname: string): boolean {
  return pathname === "/";
}
