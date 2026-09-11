"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { parseAnyDate, parseBulk } from "@/lib/bulkParse";
import { generateId, loadSubscriptions, saveSubscriptions } from "@/lib/storage";
import type { BillingCycle, Subscription } from "@/lib/types";
import {
  ArrowLeftIcon,
  CheckIcon,
  ClipboardIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from "./icons";

const CURRENCIES = ["USD", "PKR"];

interface Row {
  id: string;
  name: string;
  price: string;
  currency: string;
  cycle: BillingCycle | "";
  date: string;
  reminder: string;
}

const EMPTY_REMINDER = "7";

function emptyRow(): Row {
  return {
    id: "blank",
    name: "",
    price: "",
    currency: "USD",
    cycle: "",
    date: "",
    reminder: EMPTY_REMINDER,
  };
}

function validateRow(row: Row): string | null {
  if (!row.name.trim()) return "Name is required.";
  const price = parseFloat(row.price);
  if (!row.price.trim() || !Number.isFinite(price) || price <= 0) {
    return "Enter a valid price.";
  }
  if (/^[A-Za-z]{3}$/.test(row.currency.trim()) === false) {
    return "3-letter currency code.";
  }
  if (!row.cycle) return "Pick monthly or yearly.";
  if (!row.date.trim()) return "Enter a renewal date.";
  if (!parseAnyDate(row.date)) return "Unrecognized date.";
  if (row.reminder.trim() !== "") {
    const n = Number(row.reminder);
    if (!Number.isFinite(n) || n < 0 || n > 90) return "Reminder: 0–90 days.";
  }
  return null;
}

function isUnused(row: Row): boolean {
  return (
    !row.name.trim() &&
    !row.price.trim() &&
    !row.date.trim() &&
    !row.reminder.trim()
  );
}

const DESKTOP_GRID =
  "sm:grid-cols-[1.5rem_minmax(8rem,1.5fr)_4.5rem_4.75rem_6rem_6.5rem_3.5rem_2.25rem]";

const CELL =
  "w-full rounded-lg border bg-white px-2 py-2 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:ring-2";

const CELL_OK =
  "border-zinc-200 focus:border-indigo-500 focus:ring-indigo-100";
const CELL_BAD =
  "border-rose-300 focus:border-rose-500 focus:ring-rose-100";

function FieldLabel({ text }: { text: string }) {
  return (
    <span className="mb-1 block text-[11px] font-medium text-zinc-400 sm:hidden">
      {text}
    </span>
  );
}

export default function BulkAdd() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [blank, setBlank] = useState<Row>(emptyRow);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const cellRefs = useRef<Record<string, HTMLInputElement | HTMLSelectElement | null>>({});

  const checks = useMemo(() => {
    const map = new Map<string, { empty: boolean; error: string | null }>();
    for (const row of rows) {
      const empty = isUnused(row);
      map.set(row.id, { empty, error: empty ? null : validateRow(row) });
    }
    return map;
  }, [rows]);

  const readyRows = rows.filter((r) => {
    const c = checks.get(r.id);
    return c && !c.empty && !c.error;
  });
  const needsFixRows = rows.filter((r) => {
    const c = checks.get(r.id);
    return c && !c.empty && c.error;
  });
  const readyCount = readyRows.length;
  const needsFixCount = needsFixRows.length;

  function updateRow(id: string, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRow(id: string) {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  function commitBlank() {
    if (!blank.name.trim()) return;
    setRows((prev) => [...prev, { ...blank, id: generateId() }]);
    setBlank(emptyRow());
  }

  function focusCell(id: string, col: string) {
    cellRefs.current[`${id}|${col}`]?.focus();
  }

  function handleEnter(e: React.KeyboardEvent, rowId: string, col: string) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const index = rows.findIndex((r) => r.id === rowId);
    const nextRow = rows[index + 1];
    if (nextRow) {
      focusCell(nextRow.id, col);
    } else {
      commitBlank();
      focusCell("blank", col);
    }
  }

  function handleBlankBlur(e: React.FocusEvent) {
    const next = e.relatedTarget as HTMLElement | null;
    if (next && next.closest && next.closest('[data-row="blank"]')) return;
    commitBlank();
  }

  function openPasteDialog() {
    setFlash(null);
    setPasteText("");
    setPasteOpen(true);
    navigator.clipboard?.readText().then(
      (text) => {
        if (text) setPasteText(text);
      },
      () => {},
    );
  }

  function applyPaste() {
    const entries = parseBulk(pasteText);
    const good = entries.filter((e) => e.ok);
    if (good.length === 0) {
      setFlash("Nothing could be parsed — check the lines you pasted.");
      return;
    }
    const added: Row[] = good.map((e) => ({
      id: generateId(),
      name: e.name as string,
      price: String(e.price),
      currency: (e.currency as string) || "USD",
      cycle: (e.cycle as BillingCycle) || "monthly",
      date: e.renewalDate as string,
      reminder: String(e.reminderDays ?? 7),
    }));
    setRows(added);
    setBlank(emptyRow());
    setPasteOpen(false);
    setPasteText("");
  }

  function clearAll() {
    setRows([]);
    setBlank(emptyRow());
  }

  function importAll() {
    if (needsFixCount > 0) {
      setAttempted(true);
      return;
    }
    if (readyRows.length === 0) return;
    const now = Date.now();
    const next: Subscription[] = [
      ...loadSubscriptions(),
      ...readyRows.map((r) => {
        const interval = Math.min(90, Math.max(0, Math.round(Number(r.reminder) || 0)));
        return {
          id: generateId(),
          name: r.name.trim(),
          price: parseFloat(r.price),
          currency: (r.currency.trim() || "USD").toUpperCase(),
          cycle: r.cycle as BillingCycle,
          renewalDate: parseAnyDate(r.date) as string,
          reminderDays: r.reminder.trim() === "" ? 7 : interval,
          reminderIntervals: [r.reminder.trim() === "" ? 7 : interval],
          active: true,
          createdAt: now,
        };
      }),
    ];
    saveSubscriptions(next);
    router.push("/");
  }

  function cellInputs(row: Row, isBlank: boolean) {
    const check = isBlank ? null : checks.get(row.id) ?? null;
    const isComplete = check && !check.empty;
    const error = attempted && check && !check.empty ? check.error : null;

    const set = isBlank
      ? (patch: Partial<Row>) => setBlank((prev) => ({ ...prev, ...patch }))
      : (patch: Partial<Row>) => updateRow(row.id, patch);

    const err = Boolean(error);

    return (
      <>
        <div className="col-span-2 flex items-center gap-2.5 sm:contents">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center sm:h-auto sm:w-auto">
            {isBlank || !isComplete ? null : error ? (
              <XIcon className="h-4 w-4 shrink-0 text-rose-500" />
            ) : (
              <CheckIcon className="h-4 w-4 shrink-0 text-emerald-500" />
            )}
          </span>

          <div className="flex-1 sm:contents">
            <FieldLabel text="Name" />
            <input
              value={row.name}
              onChange={(e) => set({ name: e.target.value })}
              onKeyDown={(e) => handleEnter(e, row.id, "name")}
              ref={(el) => {
                cellRefs.current[`${row.id}|name`] = el;
              }}
              placeholder="YouTube Premium"
              className={`${CELL} ${err ? CELL_BAD : CELL_OK}`}
            />
          </div>
        </div>

        <div className="sm:contents">
          <FieldLabel text="Price" />
          <input
            value={row.price}
            onChange={(e) => set({ price: e.target.value.replace(/[^0-9.]/g, "") })}
            onKeyDown={(e) => handleEnter(e, row.id, "price")}
            ref={(el) => {
              cellRefs.current[`${row.id}|price`] = el;
            }}
            inputMode="decimal"
            placeholder="13.99"
            className={`${CELL} ${err ? CELL_BAD : CELL_OK}`}
          />
        </div>

        <div className="sm:contents">
          <FieldLabel text="Currency" />
          <select
            value={row.currency}
            onChange={(e) => set({ currency: e.target.value })}
            ref={(el) => {
              cellRefs.current[`${row.id}|currency`] = el;
            }}
            className={`${CELL} appearance-none ${err ? CELL_BAD : CELL_OK}`}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:contents">
          <FieldLabel text="Cycle" />
          <select
            value={row.cycle}
            onChange={(e) => set({ cycle: e.target.value as BillingCycle | "" })}
            ref={(el) => {
              cellRefs.current[`${row.id}|cycle`] = el;
            }}
            className={`${CELL} appearance-none ${err ? CELL_BAD : CELL_OK}`}
          >
            <option value="">Cycle</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </div>

        <div className="sm:contents">
          <FieldLabel text="Renewal date" />
          <input
            type="date"
            value={row.date}
            onChange={(e) => set({ date: e.target.value })}
            onKeyDown={(e) => handleEnter(e, row.id, "date")}
            ref={(el) => {
              cellRefs.current[`${row.id}|date`] = el;
            }}
            className={`${CELL} ${err ? CELL_BAD : CELL_OK}`}
          />
        </div>

        <div className="col-span-2 sm:contents">
          <FieldLabel text="Remind · days" />
          <input
            value={row.reminder}
            onChange={(e) => set({ reminder: e.target.value.replace(/[^0-9]/g, "") })}
            onKeyDown={(e) => handleEnter(e, row.id, "reminder")}
            ref={(el) => {
              cellRefs.current[`${row.id}|reminder`] = el;
            }}
            inputMode="numeric"
            placeholder="7"
            className={`${CELL} ${CELL_OK}`}
          />
        </div>

        <button
          onClick={() => (isBlank ? undefined : removeRow(row.id))}
          disabled={isBlank}
          title="Delete row"
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors enabled:hover:bg-rose-50 enabled:hover:text-rose-600 disabled:opacity-30 sm:static sm:h-7 sm:w-7"
        >
          <TrashIcon className="h-4 w-4" />
        </button>

        {error && (
          <p className="col-span-2 px-1 text-xs text-rose-600 sm:col-span-full">
            {error}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-800"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to dashboard
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Bulk Add
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Type rows below, or paste a whole list — it auto-parses everything.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={openPasteDialog}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 shadow-sm transition-colors hover:bg-zinc-50"
          >
            <ClipboardIcon className="h-4 w-4" />
            Paste list
          </button>
          <button
            onClick={clearAll}
            disabled={rows.length === 0}
            className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-500 shadow-sm transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <TrashIcon className="h-4 w-4" />
            Clear
          </button>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-zinc-200/80 bg-white p-3 shadow-sm sm:p-4">
        <div className={`hidden gap-2 rounded-lg bg-zinc-50 px-2 py-2 sm:grid ${DESKTOP_GRID}`}>
          <span />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Subscription</span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Price</span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Currency</span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Cycle</span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Renewal</span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Remind</span>
          <span />
        </div>

        <div className="space-y-3 py-3">
          {rows.map((row) => (
            <div
              key={row.id}
              data-row={row.id}
              className={`relative grid grid-cols-2 items-end gap-2 rounded-xl border border-zinc-200/70 bg-zinc-50/60 p-3 sm:grid sm:items-center sm:gap-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 ${DESKTOP_GRID}`}
            >
              {cellInputs(row, false)}
            </div>
          ))}

          <div
            data-row="blank"
            onBlur={handleBlankBlur}
            className={`relative grid grid-cols-2 items-end gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50/40 p-3 sm:grid sm:items-center sm:gap-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 ${DESKTOP_GRID}`}
          >
            {cellInputs(blank, true)}
          </div>

          <button
            onClick={() => setRows((prev) => [...prev, { ...emptyRow(), id: generateId() }])}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 py-2.5 text-sm font-medium text-zinc-500 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-600"
          >
            <PlusIcon className="h-4 w-4" />
            Add row
          </button>
        </div>

        <p className="border-t border-zinc-100 pt-3 text-xs text-zinc-400">
          Tab moves across · Enter moves down and saves the row. Pick the date
          from the calendar, or paste piped lines like{" "}
          <span className="font-mono text-zinc-500">Netflix | 15.49 | monthly | 2026-10-04 | USD | 5</span>{" "}
          for the fastest entry.
        </p>
      </div>

      {rows.length > 0 && (
        <div className="sticky bottom-0 z-10 mt-5 -mx-4 sm:bottom-3 sm:mx-0">
          <div className="flex items-center justify-between gap-3 rounded-t-2xl border border-b-0 border-x-0 border-zinc-200/80 bg-white/95 px-4 py-3 shadow-[0_-6px_20px_rgba(0,0,0,0.06)] backdrop-blur sm:rounded-2xl sm:border sm:px-3 sm:shadow-lg sm:shadow-zinc-900/5">
            <p className="px-1 text-sm text-zinc-500">
              <span className="font-semibold text-zinc-900">{readyCount}</span>{" "}
              ready
              {attempted && needsFixCount > 0 && (
                <>
                  {" "}
                  ·{" "}
                  <span className="font-semibold text-rose-600">
                    {needsFixCount}
                  </span>{" "}
                  need attention
                </>
              )}
            </p>
            <button
              onClick={importAll}
              disabled={readyCount === 0}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <PlusIcon className="h-4 w-4" />
              Add {readyCount}
            </button>
          </div>
        </div>
      )}

      {pasteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
          onClick={() => setPasteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900">
                Paste your list
              </h2>
              <button
                onClick={() => setPasteOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-sm text-zinc-500">
              One per line — commas, tabs, pipes or plain text all work. Natural
              phrases like
              <span className="font-mono text-xs text-zinc-600">
                {" "}
                &quot;remind me 7 days before&quot;
              </span>{" "}
              are ignored.
            </p>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={8}
              spellCheck={false}
              autoFocus
              placeholder={
                "YouTube Premium $13.99 monthly 30 Aug 2026\nNetflix | 15.49 | monthly | 2026-10-04 | USD | 5\niCloud+ 2.99 monthly 18 Oct 2026 3"
              }
              className="mt-4 w-full resize-y rounded-xl border border-zinc-200 bg-white px-3.5 py-3 font-mono text-[13px] leading-6 text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />

            {flash && <p className="mt-2 text-xs text-rose-600">{flash}</p>}

            <div className="mt-4 flex gap-2">
              <button
                onClick={applyPaste}
                className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
              >
                Parse &amp; fill table
              </button>
              <button
                onClick={() => setPasteOpen(false)}
                className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}