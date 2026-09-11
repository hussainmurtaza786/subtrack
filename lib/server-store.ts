import { Redis } from "@upstash/redis";
import type { Subscription } from "./types";

const SUBSCRIPTIONS_KEY = "subtrack:subscriptions";
const REMINDER_LOG_KEY = "subtrack:reminder-log";

let client: Redis | null = null;
let initAttempted = false;

function getClient(): Redis | null {
  if (client) return client;
  if (initAttempted) return null;
  initAttempted = true;

  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    console.warn("[server-store] No Redis env vars — server-side store disabled.");
    return null;
  }

  client = new Redis({ url, token });
  return client;
}

export async function storeSubscriptions(subs: Subscription[]): Promise<void> {
  const c = getClient();
  if (!c) return;
  try {
    await c.set(SUBSCRIPTIONS_KEY, JSON.stringify(subs));
  } catch (err) {
    console.error("[server-store] storeSubscriptions failed:", err);
  }
}

export async function loadSubscriptions(): Promise<Subscription[]> {
  const c = getClient();
  if (!c) return [];
  try {
    const raw = await c.get<string>(SUBSCRIPTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Subscription[]) : [];
  } catch (err) {
    console.error("[server-store] loadSubscriptions failed:", err);
    return [];
  }
}

export async function hasReminder(key: string): Promise<boolean> {
  const c = getClient();
  if (!c) return false;
  try {
    const val = await c.hget<string>(REMINDER_LOG_KEY, key);
    return val === "1";
  } catch (err) {
    console.error("[server-store] hasReminder failed:", err);
    return false;
  }
}

export async function logReminder(key: string): Promise<void> {
  const c = getClient();
  if (!c) return;
  try {
    await c.hset(REMINDER_LOG_KEY, { [key]: "1" });
  } catch (err) {
    console.error("[server-store] logReminder failed:", err);
  }
}

export async function pruneStaleReminders(olderThanDate: string): Promise<void> {
  const c = getClient();
  if (!c) return;
  try {
    const all = await c.hgetall<Record<string, string>>(REMINDER_LOG_KEY);
    if (!all || Object.keys(all).length === 0) return;
    const stale: string[] = [];
    for (const key of Object.keys(all)) {
      const parts = key.split(":");
      const datePart = parts[1];
      if (datePart && datePart < olderThanDate) {
        stale.push(key);
      }
    }
    if (stale.length > 0) {
      await c.hdel(REMINDER_LOG_KEY, ...stale);
    }
  } catch (err) {
    console.error("[server-store] pruneStaleReminders failed:", err);
  }
}
