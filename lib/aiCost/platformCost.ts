/* Platform AI cost (subscriptions phase 5f): a defensive reading of GET /api/v1/admin/ai-cost and
   the words the page shows. Pure, tested. */

import { CREDIT_FEATURE_LABELS } from "@/lib/planCatalog";

export const COST_DAYS = [7, 30, 90] as const;
export type CostDays = (typeof COST_DAYS)[number];

export type CostTotals = {
  attempts: number;
  succeeded: number;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  unpricedTokens: number;
};

export type PlatformAiCost = {
  asOf: string;
  days: CostDays;
  from: string;
  to: string;
  organizations: { checked: number; truncated: boolean; failed: number };
  total: CostTotals;
  byDay: Array<{ day: string } & CostTotals>;
  byModel: Array<{ model: string } & CostTotals>;
  byFeature: Array<{ feature: string } & CostTotals>;
  unpricedModels: string[];
  /** Rows the answer had that couldn't be read: the total then covers more than the lists. */
  omitted: number;
};

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const KEY = /^[A-Za-z0-9._:/-]{1,200}$/;

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
const isoTime = (value: unknown): string | null =>
  typeof value === "string" && ISO_TIME.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
const realDay = (value: unknown): string | null =>
  typeof value === "string" && DAY.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value ? value : null;
const keyOf = (value: unknown): string | null => (typeof value === "string" && KEY.test(value) ? value : null);

const totalsOf = (value: unknown): CostTotals | null => {
  const row = objectOf(value);
  const totals = {
    attempts: count(row?.attempts), succeeded: count(row?.succeeded), inputTokens: count(row?.inputTokens),
    outputTokens: count(row?.outputTokens), costMicros: count(row?.costMicros), unpricedTokens: count(row?.unpricedTokens),
  };
  if (Object.values(totals).some((n) => n === null)) return null;
  const t = totals as CostTotals;
  return t.succeeded <= t.attempts ? t : null;
};

/** The days asked for in the address: 7, 30 or 90, else 30. */
export const costDaysOf = (value: unknown): CostDays => {
  const days = Number(typeof value === "string" ? value : "");
  return (COST_DAYS as readonly number[]).includes(days) ? (days as CostDays) : 30;
};

/** The answer, or null when it isn't one (or isn't for the days asked): the page says it couldn't load. */
export const parsePlatformAiCost = (value: unknown, days: CostDays): PlatformAiCost | null => {
  const data = objectOf(value);
  const organizations = objectOf(data?.organizations);
  if (!data || !organizations || data.days !== days || typeof organizations.truncated !== "boolean") return null;
  const asOf = isoTime(data.asOf);
  const from = isoTime(data.from);
  const to = isoTime(data.to);
  const total = totalsOf(data.total);
  const checked = count(organizations.checked);
  const failed = count(organizations.failed);
  const lists = [data.byDay, data.byModel, data.byFeature, data.unpricedModels];
  if (!asOf || !from || !to || Date.parse(from) > Date.parse(to) || !total || checked === null || failed === null || lists.some((list) => !Array.isArray(list) || list.length > 500)) return null;
  let omitted = 0;
  // Unreadable rows, and a second row for a key already read, are dropped and counted.
  const rows = <T>(list: unknown[], read: (row: Record<string, unknown>, totals: CostTotals) => (T & { key: string }) | null): T[] => {
    const seen = new Set<string>();
    return list.flatMap((entry) => {
      const row = objectOf(entry);
      const totals = totalsOf(row);
      const parsed = row && totals ? read(row, totals) : null;
      if (!parsed || seen.has(parsed.key)) {
        omitted += 1;
        return [];
      }
      seen.add(parsed.key);
      delete (parsed as { key?: string }).key;
      return [parsed as T];
    });
  };
  const byDay = rows(data.byDay as unknown[], (row, totals) => {
    const day = realDay(row.day);
    return day ? { key: day, day, ...totals } : null;
  }).sort((a, b) => a.day.localeCompare(b.day));
  const byModel = rows(data.byModel as unknown[], (row, totals) => {
    const model = keyOf(row.model);
    return model ? { key: model, model, ...totals } : null;
  });
  const byFeature = rows(data.byFeature as unknown[], (row, totals) => {
    const feature = keyOf(row.feature);
    return feature ? { key: feature, feature, ...totals } : null;
  });
  const unpricedModels = (data.unpricedModels as unknown[]).flatMap((entry) => {
    const model = keyOf(entry);
    if (!model) omitted += 1;
    return model ? [model] : [];
  });
  return { asOf, days, from, to, organizations: { checked, truncated: organizations.truncated, failed }, total, byDay, byModel, byFeature, unpricedModels, omitted };
};

/** "$0.0042", "$12.40" or "$1,240": micro-dollars as dollars; very small amounts keep four places,
    and an amount too small for them reads "under $0.0001", never "$0.0000". */
export const costLabel = (micros: number): string => {
  if (micros > 0 && micros < 50) return "under $0.0001";
  const dollars = micros / 1_000_000;
  const digits = dollars === 0 || dollars >= 1000 ? 0 : dollars < 0.01 ? 4 : 2;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(dollars);
};

/** "1.2M", "34.5K" or "980": a token count, short. */
export const tokensLabel = (tokens: number): string => {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 10_000) return `${(tokens / 1_000).toFixed(1)}K`;
  return tokens.toLocaleString("en-US");
};

/** The feature's name as the Plans page gives it, or its key when that page doesn't know it. */
export const featureName = (feature: string): string => CREDIT_FEATURE_LABELS[feature] ?? feature;

/** "$1.20", or "$1.20 at least" when some of the tokens behind it have no price. */
export const costWithUnpriced = (row: CostTotals): string =>
  `${costLabel(row.costMicros)}${row.unpricedTokens > 0 ? " at least" : ""}`;
