import type { Subscription } from "./types";
import { daysUntil } from "./dates";
import { formatMoney, formatDateFull } from "./format";

function reminderPhrase(days: number): string {
  if (days === 0) return "renews **today**";
  if (days === 1) return "renews **tomorrow**";
  return `renews in **${days} days**`;
}

export function buildReminderEmbed(
  sub: Subscription,
): { embeds: object[] } {
  const days = daysUntil(sub.renewalDate);
  const renewal = formatDateFull(sub.renewalDate);
  const price = formatMoney(sub.price, sub.currency);

  const title =
    days === 0
      ? `${sub.name} renews today`
      : days === 1
        ? `${sub.name} renews tomorrow`
        : `${sub.name} renews in ${days} days`;

  return {
    embeds: [
      {
        title,
        color: days <= 1 ? 0xff4444 : days <= 3 ? 0xffaa33 : 0x5865f2,
        fields: [
          { name: "\u200b", value: `\ud83d\udd14 **Subscription Reminder**\n${sub.name} ${reminderPhrase(days)}.`, inline: false },
          { name: "\ud83d\udcb0 Price", value: price, inline: true },
          { name: "\ud83d\udcc5 Renewal", value: renewal, inline: true },
          { name: "\u26a0\ufe0f Note", value: "Cancel it if you don't want to renew.", inline: false },
        ],
      },
    ],
  };
}

export async function sendDiscordReminder(
  webhookUrl: string,
  sub: Subscription,
): Promise<boolean> {
  const body = buildReminderEmbed(sub);
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(`[discord] Webhook failed (${res.status}): ${text.slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[discord] Webhook fetch error:", err);
    return false;
  }
}

export function reminderKey(subId: string, renewalDate: string, interval: number): string {
  return `${subId}:${renewalDate}:${interval}`;
}
