/**
 * Compare MongoDB ObjectIds by their stored value rather than object identity.
 * @param {import("mongodb").ObjectId} left
 * @param {import("mongodb").ObjectId} right
 */
export function sameObjectId(left, right) {
  return left.equals(right);
}
