import type { Subscription } from "./types";

export async function syncSubscriptions(subs: Subscription[]): Promise<void> {
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscriptions: subs }),
    });
    if (!res.ok) {
      console.warn(`[sync] Server sync failed (${res.status}).`);
    }
  } catch {
    console.warn("[sync] Server sync unreachable — continuing offline.");
  }
}