import type { PurchasesResponse } from "./types";

/** null when the request fails, so one broken section doesn't take the page down. */
export async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`/api/${path}`);
    if (response.status === 401) location.replace("/login"); // the session has ended
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

/** null on success, otherwise what went wrong. */
export async function signIn(password: string): Promise<string | null> {
  try {
    const response = await fetch("/api/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }),
    });
    const result = (await response.json()) as { ok: boolean; error?: string };
    return result.ok ? null : result.error ?? "unknown";
  } catch {
    return "network";
  }
}

export async function signOut(): Promise<void> {
  await fetch("/api/logout", { method: "POST" }).catch(() => {});
  location.replace("/login");
}

async function purchases(pin: string, init?: RequestInit): Promise<PurchasesResponse> {
  try {
    const response = await fetch("/api/purchases", {
      ...init,
      // fetch() throws on unusual characters in a header; those can never be the right PIN.
      headers: { "Content-Type": "application/json", "X-Pin": /^[\x20-\x7e]*$/.test(pin) ? pin : "invalid" },
    });
    return (await response.json()) as PurchasesResponse;
  } catch {
    return { ok: false, error: "network" };
  }
}

export const getPurchases = (pin: string) => purchases(pin);
export const addPurchase = (pin: string, date: string, amount: number) =>
  purchases(pin, { method: "POST", body: JSON.stringify({ date, amount }) });
