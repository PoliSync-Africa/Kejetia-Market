export type PaystackBank = { name: string; code: string };

export async function getPaystackGhanaBanks(): Promise<PaystackBank[]> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new Error("Paystack bank directory is not configured.");

  const response = await fetch(
    "https://api.paystack.co/bank?country=ghana&currency=GHS&type=ghipss",
    {
      method: "GET",
      headers: { Authorization: `Bearer ${secret}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    }
  );
  const result = await response.json().catch(() => null) as {
    status?: boolean;
    data?: Array<{ name?: unknown; code?: unknown; active?: unknown }>;
  } | null;

  if (!response.ok || result?.status !== true || !Array.isArray(result.data)) {
    throw new Error("Paystack could not provide the current Ghana bank directory.");
  }

  return result.data
    .filter((bank) => typeof bank.name === "string" && bank.name.trim() && typeof bank.code === "string" && bank.code.trim() && bank.active !== false)
    .map((bank) => ({ name: String(bank.name).trim(), code: String(bank.code).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function isSupportedPaystackGhanaBank(name: string, code: string) {
  const banks = await getPaystackGhanaBanks();
  return banks.some((bank) => bank.code === code && bank.name.toLowerCase() === name.trim().toLowerCase());
}
