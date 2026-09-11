import { NextResponse } from "next/server";
import { daysUntil, toISODate, today } from "@/lib/dates";
import { reminderKey, sendDiscordReminder } from "@/lib/discord";
import { getReminderIntervals } from "@/lib/renewals";
import { hasReminder, loadSubscriptions, logReminder, pruneStaleReminders } from "@/lib/server-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    console.warn("[cron] DISCORD_WEBHOOK_URL not set — skipping.");
    return NextResponse.json({ checked: 0, sent: 0, skipped: true });
  }

  const subs = await loadSubscriptions();
  let sent = 0;
  const failures: string[] = [];

  for (const sub of subs) {
    if (!sub.active) continue;
    const days = daysUntil(sub.renewalDate);
    if (days < 0) continue;

    const intervals = getReminderIntervals(sub);
    for (const interval of intervals) {
      if (days !== interval) continue;

      const key = reminderKey(sub.id, sub.renewalDate, interval);
      const alreadySent = await hasReminder(key);
      if (alreadySent) continue;

      const ok = await sendDiscordReminder(webhookUrl, sub);
      if (ok) {
        await logReminder(key);
        sent += 1;
      } else {
        failures.push(sub.name);
      }
    }
  }

  await pruneStaleReminders(toISODate(today()));

  return NextResponse.json({
    checked: subs.filter((s) => s.active).length,
    sent,
    failures,
  });
}