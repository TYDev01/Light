import { same } from "@/lib/auth";
import { query } from "@/lib/db";
import { env } from "@/lib/env";
import { handle, json } from "@/lib/http";
import { parsePurchase } from "@/lib/purchase-input";
import { clientAddress, createLimiter } from "@/lib/rate-limit";
import type { PurchasesResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

const limiter = createLimiter(10);

/** null when the PIN is right, otherwise the refusal to send back. */
function refuse(request: Request): Response | null {
  const pin = request.headers.get("x-pin");
  const who = clientAddress(request);
  if (limiter.blocked(who)) return json({ ok: false, error: "too_many" }, 429);
  if (pin && same(pin, env.spendPin)) {
    limiter.clear(who);
    return null;
  }
  if (pin) limiter.fail(who);
  return json({ ok: false, error: "bad_pin" }, 401);
}

async function list(): Promise<Response> {
  const rows = await query<{ day: string; amount: string; units: string }>(
    "SELECT purchased_on::text AS day, amount, units FROM purchases ORDER BY purchased_on, id",
  );
  return json<PurchasesResponse>({
    ok: true,
    tariff: env.tariff,
    purchases: rows.map((row) => ({ date: row.day, amount: Number(row.amount), units: Number(row.units) })),
  });
}

export function GET(request: Request) {
  return handle(request, async () => refuse(request) ?? list());
}

export function POST(request: Request) {
  return handle(request, async () => {
    const refusal = refuse(request);
    if (refusal) return refusal;
    const purchase = parsePurchase(await request.json().catch(() => null));
    if ("error" in purchase) return json({ ok: false, error: purchase.error }, 400);
    await query("INSERT INTO purchases (purchased_on, amount, units) VALUES ($1, $2, $3)", [
      purchase.date,
      purchase.amount,
      purchase.amount / env.tariff,
    ]);
    return list();
  });
}
