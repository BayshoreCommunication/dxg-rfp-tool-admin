/* The admin billing overview (subscriptions phase 5a): a defensive reading of
   GET /api/v1/admin/billing/overview and the words the page shows. Pure, tested. */

export type BillingOverview = {
  asOf: string;
  month: string;
  organizations: {
    total: number;
    exempt: number;
    byPlan: Array<{ key: string; name: string; organizations: number; subscribed: number }>;
  };
  revenue: {
    byCurrency: Array<{ currency: string; mrrCents: number; arrCents: number; subscriptions: number }>;
    subscriptions: { month: number; year: number };
    unpriced: number;
  };
  thisMonth: {
    newSubscriptions: number;
    upgrades: number;
    downgrades: number;
    cancellations: number;
    fellBackAfterGrace: number;
    staffChanges: number;
    truncated: boolean;
  };
  payments: {
    graceDays: number;
    inGrace: Array<{ organizationId: string; name: string; planName: string; pastDueSince: string; graceEndsAt: string }>;
    /** How many are in their grace period; the list holds at most 100 of them. */
    inGraceTotal: number;
    pastGrace: number;
  };
};

const ORGANIZATION_ID = /^[a-f0-9]{24}$/;
const CURRENCY = /^[a-z]{3}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
const shortText = (value: unknown, max = 200): string | null =>
  typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null;
const isoDate = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
const listOf = <T>(value: unknown, item: (entry: unknown) => T | null, max = 500): T[] | null =>
  Array.isArray(value) && value.length <= max ? value.map(item).filter((entry): entry is T => entry !== null) : null;

/** The overview, or null when the answer isn't one: the page then says it couldn't load. */
export const parseBillingOverview = (value: unknown): BillingOverview | null => {
  const data = objectOf(value);
  const organizations = objectOf(data?.organizations);
  const revenue = objectOf(data?.revenue);
  const subscriptions = objectOf(revenue?.subscriptions);
  const month = objectOf(data?.thisMonth);
  const payments = objectOf(data?.payments);
  if (!data || !organizations || !revenue || !subscriptions || !month || !payments) return null;
  const asOf = isoDate(data.asOf);
  const monthKey = typeof data.month === "string" && MONTH.test(data.month) ? data.month : null;
  const byPlan = listOf(organizations.byPlan, (entry) => {
    const row = objectOf(entry);
    const key = shortText(row?.key, 40);
    const name = shortText(row?.name, 80);
    const orgs = count(row?.organizations);
    const subscribed = count(row?.subscribed);
    return key && name && orgs !== null && subscribed !== null && subscribed <= orgs ? { key, name, organizations: orgs, subscribed } : null;
  });
  const byCurrency = listOf(revenue.byCurrency, (entry) => {
    const row = objectOf(entry);
    const currency = typeof row?.currency === "string" && CURRENCY.test(row.currency) ? row.currency : null;
    const mrrCents = count(row?.mrrCents);
    const arrCents = count(row?.arrCents);
    const subs = count(row?.subscriptions);
    return currency && mrrCents !== null && arrCents !== null && subs !== null ? { currency, mrrCents, arrCents, subscriptions: subs } : null;
  }, 50);
  const inGrace = listOf(payments.inGrace, (entry) => {
    const row = objectOf(entry);
    const organizationId = typeof row?.organizationId === "string" && ORGANIZATION_ID.test(row.organizationId) ? row.organizationId : null;
    const name = shortText(row?.name);
    const planName = shortText(row?.planName, 80);
    const pastDueSince = isoDate(row?.pastDueSince);
    const graceEndsAt = isoDate(row?.graceEndsAt);
    return organizationId && name && planName && pastDueSince && graceEndsAt ? { organizationId, name, planName, pastDueSince, graceEndsAt } : null;
  }, 100);
  const numbers = {
    total: count(organizations.total), exempt: count(organizations.exempt),
    month: count(subscriptions.month), year: count(subscriptions.year), unpriced: count(revenue.unpriced),
    newSubscriptions: count(month.newSubscriptions), upgrades: count(month.upgrades), downgrades: count(month.downgrades),
    cancellations: count(month.cancellations), fellBackAfterGrace: count(month.fellBackAfterGrace), staffChanges: count(month.staffChanges),
    graceDays: count(payments.graceDays), pastGrace: count(payments.pastGrace), inGraceTotal: count(payments.inGraceTotal),
  };
  if (!asOf || !monthKey || !byPlan || !byCurrency || !inGrace || Object.values(numbers).some((n) => n === null)) return null;
  const n = numbers as Record<keyof typeof numbers, number>;
  return {
    asOf,
    month: monthKey,
    organizations: { total: n.total, exempt: n.exempt, byPlan },
    revenue: { byCurrency, subscriptions: { month: n.month, year: n.year }, unpriced: n.unpriced },
    thisMonth: {
      newSubscriptions: n.newSubscriptions, upgrades: n.upgrades, downgrades: n.downgrades, cancellations: n.cancellations,
      fellBackAfterGrace: n.fellBackAfterGrace, staffChanges: n.staffChanges, truncated: month.truncated === true,
    },
    // The total is never below the rows shown (an older backend without it, or a parser drop).
    payments: { graceDays: n.graceDays, inGrace, inGraceTotal: Math.max(n.inGraceTotal, inGrace.length), pastGrace: n.pastGrace },
  };
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "December 2026" for "2026-12". */
export const monthLabel = (month: string): string => {
  const [year, index] = month.split("-").map(Number);
  return MONTHS[index - 1] ? `${MONTHS[index - 1]} ${year}` : month;
};
/** "21 Dec 2026" (UTC, as the backend counts days). */
export const dayLabel = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)} ${date.getUTCFullYear()}`;
};
/** "$1,234" (whole units from 100 and for zero, cents kept between), in the currency's own symbol. */
export const moneyLabel = (cents: number, currency: string): string => {
  const amount = cents / 100;
  const whole = amount >= 100 || amount === 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: whole ? 0 : 2,
      minimumFractionDigits: whole ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency.toUpperCase()}`;
  }
};
/** Days left in a grace period, in UTC calendar days as `dayLabel` shows the date:
    "ends today", "1 day left", "3 days left". */
export const daysLeftLabel = (graceEndsAt: string, now: Date): string => {
  const end = new Date(graceEndsAt);
  const dayOf = (date: Date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const days = Math.round((dayOf(end) - dayOf(now)) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "ends today";
  return `${days} ${days === 1 ? "day" : "days"} left`;
};
