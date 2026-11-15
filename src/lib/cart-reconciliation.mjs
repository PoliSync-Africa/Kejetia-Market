/**
 * Build the browser-storage snapshot from a successfully loaded server cart.
 * The server is authoritative for both product membership and quantity.
 * @param {Array<{productId: string, quantity: number}>} serverItems
 * @returns {Record<string, number>}
 */
export function createServerCartSnapshot(serverItems) {
  return Object.fromEntries(
    serverItems
      .filter(item => typeof item.productId === "string" && item.productId.trim().length > 0 && Number.isInteger(item.quantity) && item.quantity > 0)
      .map(item => [item.productId, item.quantity])
  );
}
