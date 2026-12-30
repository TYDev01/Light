export const MAX_AMOUNT = 1_000_000_000;

type Input = { date: string; amount: number };

/** Checks a top-up sent by the browser. */
export function parsePurchase(body: unknown): Input | { error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { error: "bad_request" };
  const { date, amount: raw } = body as Record<string, unknown>;

  const parsed = typeof raw === "number" || (typeof raw === "string" && raw.trim()) ? Number(raw) : NaN;
  const amount = Math.round(parsed * 100) / 100;
  if (!(amount > 0 && amount <= MAX_AMOUNT)) return { error: "bad_amount" };

  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "0001") return { error: "bad_date" };
  const day = new Date(`${date}T00:00:00Z`);
  // JavaScript turns 30 February into 1 March; the round trip catches that.
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) return { error: "bad_date" };
  return { date, amount };
}
