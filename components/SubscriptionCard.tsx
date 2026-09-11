"use client";

import Link from "next/link";
import { useState } from "react";
import { daysUntil } from "@/lib/dates";
import { formatDateShort, formatMoney } from "@/lib/format";
import { getReminderIntervals } from "@/lib/renewals";
import type { Subscription } from "@/lib/types";
import { PencilIcon, TrashIcon } from "./icons";

const AVATAR_GRADIENTS = [
  "from-indigo-500 to-violet-600",
  "from-sky-500 to-cyan-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-fuchsia-500 to-purple-600",
];

function gradientFor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export default function SubscriptionCard({
  sub,
  onDelete,
}: {
  sub: Subscription;
  onDelete: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const days = daysUntil(sub.renewalDate);
  const isPaused = !sub.active;
  const intervals = getReminderIntervals(sub);
  const intervalLabel = isPaused
    ? null
    : intervals
        .map((d) => (d === 0 ? "day of" : `${d}d`))
        .join(" · ");

  const chipTone = isPaused
    ? "bg-zinc-100 text-zinc-500 ring-zinc-200"
    : days <= 7
      ? "bg-rose-50 text-rose-600 ring-rose-200"
      : days <= 14
        ? "bg-amber-50 text-amber-600 ring-amber-200"
        : "bg-emerald-50 text-emerald-700 ring-emerald-200";

  const chipLabel = isPaused
    ? "Cancelled"
    : days <= 0
      ? "Today"
      : days === 1
        ? "1 day left"
        : `${days} days left`;

  return (
    <div className={`flex flex-col gap-4 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:flex-row sm:items-center sm:gap-5 ${isPaused ? "opacity-75" : ""}`}>
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${
            isPaused ? "from-zinc-400 to-zinc-500" : gradientFor(sub.id)
          } text-base font-bold text-white`}
        >
          {sub.name.charAt(0).toUpperCase()}
        </span>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold tracking-tight text-zinc-900">
              {sub.name}
            </h3>
            {isPaused && (
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                Cancelled
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-zinc-500">
            {formatMoney(sub.price, sub.currency)}{" "}
            <span className="text-zinc-400">/ {sub.cycle}</span>
            {intervalLabel && (
              <span className="ml-2 text-xs text-zinc-400">
                · reminds {intervalLabel} before
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-center sm:gap-1">
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${chipTone}`}>
            {chipLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-400">
            {isPaused ? "No longer renewing" : `Renews ${formatDateShort(sub.renewalDate)}`}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1 border-t border-zinc-100 pt-3 sm:flex-col sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
        {confirming ? (
          <>
            <button
              onClick={() => onDelete(sub.id)}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
            >
              Confirm
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100"
            >
              Keep
            </button>
          </>
        ) : (
          <>
            <Link
              href={`/edit/${sub.id}`}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
              title="Edit"
            >
              <PencilIcon className="h-4 w-4" />
            </Link>
            <button
              onClick={() => setConfirming(true)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
              title="Delete"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}