export function canUseAdvertiserSelfService(role: string, sellerStatus?: string | null): boolean;
export function canStartSellerOnboarding(role: string, sellerStatus?: string | null): boolean;
export function canReviewAdvertising(role: string, staffPermissions?: string[]): boolean;
export function canManageStaff(role: string): boolean;
