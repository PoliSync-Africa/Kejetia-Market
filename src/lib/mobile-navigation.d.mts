export const MOBILE_MENU_EVENT: string;
export const MOBILE_DESTINATIONS: ReadonlyArray<{ href: string; label: string; icon: string }>;
export function isMobileDestinationActive(pathname: string, href: string): boolean;
export function nextMobileSlide(index: number, direction: number): number;
export function isPhoneUserAgent(userAgent: string | null | undefined): boolean;
export function mobileAccountLabel(signedIn: boolean | undefined): "Sign in" | "Account";
