import type { BillingCycle } from "./types";
import { toISODate } from "./dates";

export interface BulkEntry {
  ok: boolean;
  raw: string;
  error?: string;
  name?: string;
  price?: number;
  currency?: string;
  cycle?: BillingCycle;
  renewalDate?: string;
  reminderDays?: number;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const CYCLE_WORDS: Record<string, BillingCycle> = {
  m: "monthly", mo: "monthly", mon: "monthly",
  month: "monthly", months: "monthly", monthly: "monthly",
  y: "yearly", yr: "yearly", year: "yearly",
  years: "yearly", yearly: "yearly", annual: "yearly",
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  "$": "USD", "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR",
};

const STOPWORDS = new Set([
  "renews", "renewing", "renewal", "billing", "bill", "pay", "paying",
  "remind", "me", "days", "day", "before", "on", "due", "next", "/",
]);

function numericMonth(month: string): number {
  const key = month.replace(".", "").slice(0, 3).toLowerCase();
  return MONTH_INDEX[key];
}

function toISODateChecked(y: number, m: number, d: number): string | null {
  const date = new Date(y, m - 1, d);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return toISODate(date);
}

export function parseAnyDate(text: string): string | null {
  const s = text.trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (m) return toISODateChecked(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return toISODateChecked(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})\s+(\d{1,2})\s+(\d{4})$/.exec(s);
  if (m) return toISODateChecked(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})\s+([A-Za-z.]+),?\s+(\d{4})$/.exec(s);
  if (m) {
    const mi = numericMonth(m[2]);
    if (mi === undefined) return null;
    return toISODateChecked(Number(m[3]), mi + 1, Number(m[1]));
  }
  m = /^([A-Za-z.]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (m) {
    const mi = numericMonth(m[1]);
    if (mi === undefined) return null;
    return toISODateChecked(Number(m[3]), mi + 1, Number(m[2]));
  }
  return null;
}

function parseNumber(text: string): number | null {
  const cleaned = text.replace(/\s/g, "").replace(/[,]/g, ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function detectPrice(token: string): number | null {
  const m = /^[$\u20AC\u00A3\u00A5\u20B9]?(\d+(?:\.\d+)?)$/.exec(token);
  if (!m) return null;
  return Number(m[1]);
}

function splitRespectQuotes(line: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inQuote = false;
  for (const ch of line.trim()) {
    if (ch === '"') {
      inQuote = !inQuote;
      continue;
    }
    if (/\s/.test(ch) && !inQuote) {
      if (current) {
        tokens.push(current.replace(/[,;]+$/, ""));
        current = "";
      }
      continue;
    }
    current += ch;
  }
  if (current) tokens.push(current.replace(/[,;]+$/, ""));
  return tokens;
}

function parseReminderText(token: string): number | null {
  const n = parseInt(token, 10);
  if (String(n) !== token.trim()) return null;
  return n >= 0 && n <= 90 ? n : null;
}

function parseFlexible(tokens: string[]): BulkEntry {
  const result: BulkEntry = { ok: false, raw: tokens.join(" ") };
  const nameParts: string[] = [];
  let price: number | null = null;
  let currency = "USD";
  let cycle: BillingCycle | null = null;
  let renewalDate: string | null = null;
  let reminderDays = 7;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const lower = token.toLowerCase();

    if (token in CURRENCY_SYMBOLS && price === null) {
      currency = CURRENCY_SYMBOLS[token];
      continue;
    }
    if (/^[A-Za-z]{3}$/.test(token)) {
      const code = token.toUpperCase();
      if (/^(USD|EUR|GBP|JPY|INR|CAD|AUD|NZD|CHF|CNY|SEK|SGD|HKD|BRL)$/.test(code)) {
        currency = code;
        continue;
      }
    }
    if (lower in CYCLE_WORDS) {
      cycle = CYCLE_WORDS[lower];
      continue;
    }

    let foundDate = parseAnyDate(token);
    if (!foundDate && i + 2 < tokens.length) {
      const candidate = `${token} ${tokens[i + 1]} ${tokens[i + 2]}`;
      const parsed = parseAnyDate(candidate);
      if (parsed) {
        foundDate = parsed;
        i += 2;
      }
    }
    if (foundDate) {
      renewalDate = foundDate;
      continue;
    }

    if (price === null) {
      const p = detectPrice(token);
      if (p !== null) {
        price = p;
        const sym = token[0];
        if (sym in CURRENCY_SYMBOLS) currency = CURRENCY_SYMBOLS[sym];
        continue;
      }
    }

    if (price !== null && !/^\d+\.\d+$/.test(token) && reminderDays === 7) {
      const r = parseReminderText(token);
      if (r !== null) {
        reminderDays = r;
        continue;
      }
    }

    if (!STOPWORDS.has(lower)) nameParts.push(token);
  }

  if (!nameParts.length) {
    result.error = "Subscription name missing";
    return result;
  }
  if (price === null) {
    result.error = "Price not found";
    return result;
  }
  if (!cycle) {
    result.error = "Billing cycle missing (monthly/yearly)";
    return result;
  }
  if (!renewalDate) {
    result.error = "Renewal date not found";
    return result;
  }
  result.ok = true;
  result.name = nameParts.join(" ");
  result.price = price;
  result.currency = currency;
  result.cycle = cycle;
  result.renewalDate = renewalDate;
  result.reminderDays = reminderDays;
  return result;
}

export function parseBulkLine(rawLine: string): BulkEntry {
  const line = rawLine.trim();
  if (!line) {
    return { ok: false, raw: line, error: "Empty line" };
  }

  if (line.includes("|") && /^\s*\|/.test(line) === false) {
    const parts = line.split("|").map((p) => p.trim());
    const [name, priceText, cycleText, dateText, currencyText, reminderText] = [
      parts[0], parts[1], parts[2]?.toLowerCase(), parts[3], parts[4], parts[5],
    ];
    if (!name) return { ok: false, raw: line, error: "Name missing" };
    const price = parseNumber(priceText ?? "");
    if (price === null || price <= 0) {
      return { ok: false, raw: line, error: "Invalid price" };
    }
    const cycle = CYCLE_WORDS[cycleText ?? ""];
    if (!cycle) return { ok: false, raw: line, error: "Invalid cycle (monthly/yearly)" };
    const renewalDate = dateText ? parseAnyDate(dateText) : null;
    if (!renewalDate) return { ok: false, raw: line, error: "Invalid renewal date" };
    return {
      ok: true,
      raw: line,
      name,
      price,
      currency: currencyText ? currencyText.trim().toUpperCase() : "USD",
      cycle,
      renewalDate,
      reminderDays:
        reminderText !== undefined ? parseReminderText(reminderText) ?? 7 : 7,
    };
  }

  return parseFlexible(splitRespectQuotes(line));
}

export function parseBulk(raw: string): BulkEntry[] {
  return raw
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map(parseBulkLine);
}