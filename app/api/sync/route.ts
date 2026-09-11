import { NextResponse } from "next/server";
import { storeSubscriptions } from "@/lib/server-store";
import type { Subscription } from "@/lib/types";

const MAX_SUBS = 500;

export async function POST(req: Request) {
  const apiSecret = process.env.API_SECRET;
  if (apiSecret) {
    const provided = req.headers.get("x-api-secret");
    if (!provided || provided !== apiSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  let payload: { subscriptions?: unknown };
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const raw = payload.subscriptions;
  if (!Array.isArray(raw)) {
    return NextResponse.json({ error: "subscriptions must be an array" }, { status: 400 });
  }
  if (raw.length > MAX_SUBS) {
    return NextResponse.json(
      { error: `Too many subscriptions (max ${MAX_SUBS})` },
      { status: 400 },
    );
  }

  const subs = raw.filter(
    (s): s is Subscription =>
      !!s &&
      typeof s.id === "string" &&
      typeof s.name === "string" &&
      typeof s.price === "number" &&
      typeof s.currency === "string" &&
      typeof s.renewalDate === "string" &&
      typeof s.active === "boolean",
  );

  await storeSubscriptions(subs);
  return NextResponse.json({ ok: true, count: subs.length });
}