"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { daysUntil } from "@/lib/dates";
import { formatDateShort, formatDateFull, formatMoney } from "@/lib/format";
import { computeReminders, markNotified, processRenewals } from "@/lib/renewals";
import { loadSubscriptions as loadLocal, saveSubscriptions } from "@/lib/storage";
import { syncSubscriptions } from "@/lib/sync";
import type { Reminder, RenewalPrompt, Subscription } from "@/lib/types";
import SubscriptionCard from "./SubscriptionCard";
import { BellIcon, CalendarIcon, CheckIcon, PlusIcon } from "./icons";

function promptKey(p: RenewalPrompt): string {
  return `${p.id}:${p.from}`;
}

function mergePrompts(prev: RenewalPrompt[], next: RenewalPrompt[]): RenewalPrompt[] {
  const map = new Map<string, RenewalPrompt>();
  for (const p of prev) map.set(promptKey(p), p);
  for (const p of next) map.set(promptKey(p), p);
  return [...map.values()];
}

function groupByCurrency(subs: Subscription[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const sub of subs) {
    totals.set(sub.currency, (totals.get(sub.currency) ?? 0) + sub.price);
  }
  return totals;
}

function totalLabel(map: Map<string, number>): string | null {
  if (map.size === 0) return null;
  const parts: string[] = [];
  for (const [currency, amount] of map.entries()) {
    parts.push(formatMoney(amount, currency));
  }
  return parts.join("  +  ");
}

export default function Dashboard() {
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [prompts, setPrompts] = useState<RenewalPrompt[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [ready, setReady] = useState(false);
  const [notifStatus, setNotifStatus] = useState<
    "unsupported" | "default" | "denied" | "granted"
  >("default");

  useEffect(() => {
    const run = () => {
      if (typeof Notification !== "undefined") {
        setNotifStatus(Notification.permission);
      }
      const loaded = loadLocal();
      const { subs: processed, prompts: newPrompts } = processRenewals(loaded);
      const { reminders: newReminders, notifyNow } = computeReminders(processed);

      if (notifyNow.length > 0 && Notification.permission === "granted") {
        for (const sub of processed) {
          if (!notifyNow.includes(sub.id)) continue;
          const days = daysUntil(sub.renewalDate);
          const when = days === 0 ? "today" : days === 1 ? "in 1 day" : `in ${days} days`;
          new Notification(sub.name, {
            body: `${sub.name} renews ${when} — ${formatMoney(sub.price, sub.currency)}.`,
          });
        }
      }

      const final = markNotified(processed, notifyNow);
      const oldJson = JSON.stringify(loaded);
      const newJson = JSON.stringify(final);
      if (oldJson !== newJson) saveSubscriptions(final);
      syncSubscriptions(final).catch(() => {});

      setSubs(final);
      setReminders(newReminders);
      setPrompts((prev) => mergePrompts(prev, newPrompts));
      setReady(true);
    };

    run();
    const id = window.setInterval(run, 60000);
    return () => window.clearInterval(id);
  }, []);

  const activeSubs = useMemo(() => subs.filter((s) => s.active), [subs]);

  const sorted = useMemo(
    () =>
      [...activeSubs].sort(
        (a, b) => daysUntil(a.renewalDate) - daysUntil(b.renewalDate),
      ),
    [activeSubs],
  );

  const inactiveSubs = useMemo(
    () => subs.filter((s) => !s.active).sort((a, b) => b.createdAt - a.createdAt),
    [subs],
  );

  const monthlyMap = useMemo(
    () => groupByCurrency(activeSubs.filter((s) => s.cycle === "monthly")),
    [activeSubs],
  );
  const yearlyMap = useMemo(
    () => groupByCurrency(activeSubs.filter((s) => s.cycle === "yearly")),
    [activeSubs],
  );

  function persist(next: Subscription[]) {
    setSubs(next);
    saveSubscriptions(next);
  }

  function deleteSub(id: string) {
    persist(subs.filter((s) => s.id !== id));
    setPrompts((prev) => prev.filter((p) => p.id !== id));
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }

  function confirmPrompt(id: string) {
    setPrompts((prev) => prev.filter((p) => p.id !== id));
  }

  function cancelPrompt(prompt: RenewalPrompt) {
    persist(subs.map((s) => (s.id === prompt.id ? { ...s, active: false } : s)));
    setPrompts((prev) => prev.filter((p) => p.id !== prompt.id));
  }

  function enableNotifications() {
    if (typeof Notification === "undefined") return;
    Notification.requestPermission().then((permission) => {
      setNotifStatus(permission);
    });
  }

  const needNotificationEnable =
    notifStatus === "default" || notifStatus === "denied";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {ready && activeSubs.length > 0
              ? `${activeSubs.length} active subscription${activeSubs.length === 1 ? "" : "s"}`
              : "Track your subscriptions"}
          </p>
        </div>
        <Link
          href="/add"
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
        >
          <PlusIcon className="h-4 w-4" />
          Add
        </Link>
      </div>

      {needNotificationEnable && (
        <button
          onClick={enableNotifications}
          className="mb-6 flex w-full items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-left text-sm text-indigo-700 transition-colors hover:bg-indigo-100"
        >
          <BellIcon className="h-4 w-4 shrink-0" />
          <span className="flex-1">
            {notifStatus === "denied"
              ? "Reminders blocked in browser — allow notifications to get renewal alerts."
              : "Enable browser notifications to get renewal reminders."}
          </span>
          <span className="font-semibold text-indigo-800">Enable</span>
        </button>
      )}

      {prompts.length > 0 && (
        <div className="mb-6 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">
            Subscription renewed — auto-advanced
          </h2>
          <div className="space-y-3">
            {prompts.map((prompt) => (
              <div
                key={promptKey(prompt)}
                className="flex flex-col gap-3 rounded-xl bg-zinc-50 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CalendarIcon className="h-4 w-4 shrink-0 text-zinc-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-800">
                      {prompt.name}
                    </p>
                    <p className="truncate text-xs text-zinc-500">
                      Renewed {formatDateShort(prompt.from)} · next charge{" "}
                      {formatDateFull(prompt.to)} · {formatMoney(prompt.price, prompt.currency)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => confirmPrompt(prompt.id)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    Yes, renewed
                  </button>
                  <button
                    onClick={() => cancelPrompt(prompt)}
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:bg-zinc-100"
                  >
                    No, cancelled
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {reminders.length > 0 && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/80 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900">
            <BellIcon className="h-4 w-4" />
            Reminders
          </h2>
          <ul className="space-y-2">
            {reminders.map((reminder) => (
              <li key={`${reminder.id}:${reminder.daysLeft}`} className="text-sm text-amber-900">
                {reminder.name} renews{" "}
                {reminder.daysLeft === 0
                  ? "today"
                  : reminder.daysLeft === 1
                    ? "tomorrow"
                    : `in ${reminder.daysLeft} days`}{" "}
                — {formatMoney(reminder.price, reminder.currency)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Monthly subscriptions
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900">
            {totalLabel(monthlyMap) ?? "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
            Yearly subscriptions
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900">
            {totalLabel(yearlyMap) ?? "—"}
          </p>
        </div>
      </div>

      {!ready ? (
        <p className="py-10 text-center text-sm text-zinc-400">Loading…</p>
      ) : sorted.length === 0 && inactiveSubs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-6 py-14 text-center">
          <p className="text-lg font-semibold tracking-tight text-zinc-700">
            No subscriptions yet
          </p>
          <p className="mx-auto mt-1.5 max-w-xs text-sm text-zinc-500">
            Add your first subscription to start tracking renewal dates.
          </p>
          <Link
            href="/add"
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            <PlusIcon className="h-4 w-4" />
            Add Subscription
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((sub) => (
            <SubscriptionCard key={sub.id} sub={sub} onDelete={deleteSub} />
          ))}

          {inactiveSubs.length > 0 && (
            <>
              <h2 className="pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">
                Cancelled
              </h2>
              {inactiveSubs.map((sub) => (
                <SubscriptionCard key={sub.id} sub={sub} onDelete={deleteSub} />
              ))}
            </>
          )}

          {sorted.length > 0 && (
            <p className="flex items-center gap-1.5 pt-2 text-xs text-zinc-400">
              <CheckIcon className="h-3.5 w-3.5" />
              Renewals advance automatically — cancellations are always manual.
            </p>
          )}
        </div>
      )}
    </div>
  );
}