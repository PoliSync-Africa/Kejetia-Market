export function canUseAdvertiserSelfService(role, sellerStatus) {
  return (role === "buyer" || role === "seller") &&
    !(role === "seller" && sellerStatus === "suspended");
}

export function canAccessSellerOnboarding(role) {
  return role === "buyer" || role === "seller";
}

export function canStartSellerOnboarding(role, sellerStatus) {
  return (role === "buyer" || role === "seller") &&
    !(role === "seller" && (sellerStatus === "approved" || sellerStatus === "suspended"));
}

export function canReviewAdvertising(role, staffPermissions = []) {
  return role === "super_admin" ||
    (role === "staff" && Array.isArray(staffPermissions) && staffPermissions.includes("advertising:review"));
}

export function canManageStaff(role) {
  return role === "super_admin";
}
