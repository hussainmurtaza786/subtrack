import { parseISODate, advanceDate, today, daysUntil } from "./dates";
import type { Reminder, RenewalPrompt, Subscription } from "./types";

export function getReminderIntervals(sub: Subscription): number[] {
  if (sub.reminderIntervals && sub.reminderIntervals.length > 0) {
    return [...new Set(sub.reminderIntervals)].sort((a, b) => b - a);
  }
  return [sub.reminderDays];
}

export function processRenewals(
  subs: Subscription[],
): { subs: Subscription[]; prompts: RenewalPrompt[] } {
  const now = today();
  const prompts: RenewalPrompt[] = [];
  const out = subs.map((sub) => {
    if (!sub.active) return sub;
    const renewal = parseISODate(sub.renewalDate);
    if (renewal.getTime() > now.getTime()) return sub;
    const overdueDays = Math.round(
      (now.getTime() - renewal.getTime()) / 86400000,
    );
    let next = sub.renewalDate;
    let advanced = false;
    while (parseISODate(next).getTime() <= now.getTime()) {
      next = advanceDate(next, sub.cycle);
      advanced = true;
    }
    if (!advanced) return sub;
    const updated: Subscription = { ...sub, renewalDate: next };
    if (overdueDays <= 1) {
      prompts.push({
        id: sub.id,
        name: sub.name,
        price: sub.price,
        currency: sub.currency,
        from: sub.renewalDate,
        to: next,
      });
    }
    return updated;
  });
  return { subs: out, prompts };
}

export function computeReminders(
  subs: Subscription[],
): { reminders: Reminder[]; notifyNow: string[] } {
  const reminders: Reminder[] = [];
  const notifyNow: string[] = [];
  for (const sub of subs) {
    if (!sub.active) continue;
    const daysLeft = daysUntil(sub.renewalDate);
    if (daysLeft < 0) continue;
    const threshold = Math.max(...getReminderIntervals(sub));
    if (daysLeft <= threshold) {
      reminders.push({ id: sub.id, name: sub.name, price: sub.price, currency: sub.currency, daysLeft });
      if (sub.notifiedFor !== sub.renewalDate) {
        notifyNow.push(sub.id);
      }
    }
  }
  return { reminders, notifyNow };
}

export function markNotified(subs: Subscription[], ids: string[]): Subscription[] {
  return subs.map((sub) =>
    ids.includes(sub.id) ? { ...sub, notifiedFor: sub.renewalDate } : sub,
  );
}