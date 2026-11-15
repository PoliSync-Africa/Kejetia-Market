export function createServerCartSnapshot(
  serverItems: Array<{ productId: string; quantity: number }>
): Record<string, number>;
