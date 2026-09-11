"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { today, toISODate } from "@/lib/dates";
import { generateId, loadSubscriptions, saveSubscriptions } from "@/lib/storage";
import type { BillingCycle, Subscription } from "@/lib/types";
import { ArrowLeftIcon } from "./icons";

const CURRENCIES = ["USD", "PKR"];

interface FormErrors {
  name?: string;
  price?: string;
  renewalDate?: string;
}

export default function SubscriptionForm({
  existing,
}: {
  existing?: Subscription;
}) {
  const router = useRouter();
  const isEdit = Boolean(existing);

  const [name, setName] = useState(existing?.name ?? "");
  const [price, setPrice] = useState(existing ? String(existing.price) : "");
  const [currency, setCurrency] = useState(existing?.currency ?? "USD");
  const [cycle, setCycle] = useState<BillingCycle>(existing?.cycle ?? "monthly");
  const [renewalDate, setRenewalDate] = useState(existing?.renewalDate ?? "");
const [reminderIntervals, setReminderIntervals] = useState<number[]>(
  existing?.reminderIntervals?.length
    ? existing.reminderIntervals
    : [existing?.reminderDays ?? 7],
);
  const [errors, setErrors] = useState<FormErrors>({});

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: FormErrors = {};
    const cleanName = name.trim();

    if (!cleanName) nextErrors.name = "Enter a subscription name.";
    const parsedPrice = parseFloat(price);
    if (!parsedPrice || parsedPrice <= 0) {
      nextErrors.price = "Enter a valid price.";
    }
    if (!renewalDate) {
      nextErrors.renewalDate = "Pick a renewal date.";
    } else {
      const todayIso = toISODate(today());
      if (renewalDate < todayIso) {
        nextErrors.renewalDate = "Use today or a future date.";
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const intervals = [...new Set(reminderIntervals)]
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 90)
      .sort((a, b) => a - b);
    const reminder = intervals.length > 0 ? intervals[0] : 7;

    const all = loadSubscriptions();
    const draft: Subscription = {
      id: existing?.id ?? generateId(),
      name: cleanName,
      price: parsedPrice,
      currency: currency.toUpperCase() || "USD",
      cycle,
      renewalDate,
      reminderDays: reminder,
      reminderIntervals: intervals.length > 0 ? intervals : undefined,
      active: true,
      createdAt: existing?.createdAt ?? Date.now(),
    };

    const next = isEdit
      ? all.map((s) => (s.id === existing?.id ? { ...draft, notifiedFor: undefined } : s))
      : [...all, draft];

    saveSubscriptions(next);
    router.push("/");
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-800"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to dashboard
      </Link>

      <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
        {isEdit ? "Edit subscription" : "Add subscription"}
      </h1>
      <p className="mt-1 text-sm text-zinc-500">
        {isEdit
          ? "Update the details below. Renewal keeps advancing automatically."
          : "Renewals roll forward automatically — you only cancel explicitly."}
      </p>

      <form
        onSubmit={submit}
        className="mt-7 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="space-y-5">
          <div>
            <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-zinc-700">
              Subscription name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. YouTube Premium"
              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            {errors.name && <p className="mt-1.5 text-xs text-rose-600">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="price" className="mb-1.5 block text-sm font-medium text-zinc-700">
                Price
              </label>
              <input
                id="price"
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="13.99"
                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              {errors.price && <p className="mt-1.5 text-xs text-rose-600">{errors.price}</p>}
            </div>
            <div>
              <label htmlFor="currency" className="mb-1.5 block text-sm font-medium text-zinc-700">
                Currency
              </label>
              <input
                id="currency"
                type="text"
                list="currency-options"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 uppercase outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <datalist id="currency-options">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">
              Billing cycle
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1">
              {(["monthly", "yearly"] as BillingCycle[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCycle(option)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium capitalize transition-colors ${
                    cycle === option
                      ? "bg-white text-zinc-900 shadow-sm"
                      : "text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="renewalDate" className="mb-1.5 block text-sm font-medium text-zinc-700">
                Renewal date
              </label>
              <input
                id="renewalDate"
                type="date"
                value={renewalDate}
                min={toISODate(today())}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              {errors.renewalDate && (
                <p className="mt-1.5 text-xs text-rose-600">{errors.renewalDate}</p>
              )}
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                Remind me
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: 7, label: "7 days before" },
                  { value: 3, label: "3 days before" },
                  { value: 1, label: "1 day before" },
                  { value: 0, label: "On renewal day" },
                ].map((option) => {
                  const checked = reminderIntervals.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        setReminderIntervals((prev) =>
                          checked
                            ? prev.filter((v) => v !== option.value)
                            : [...prev, option.value],
                        )
                      }
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                        checked
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                          checked
                            ? "border-indigo-500 bg-indigo-500 text-white"
                            : "border-zinc-300 bg-white"
                        }`}
                      >
                        {checked && (
                          <svg
                            className="h-3 w-3"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                        )}
                      </span>
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                Discord + browser reminders fire at each selected time.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-zinc-100 pt-5">
            <button
              type="submit"
              className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
            >
              {isEdit ? "Save changes" : "Add subscription"}
            </button>
            <Link
              href="/"
              className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-50"
            >
              Cancel
            </Link>
          </div>
        </div>
      </form>
    </div>
  );
}