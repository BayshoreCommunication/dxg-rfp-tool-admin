/* The staff billing alerts (subscriptions phase 5e): a defensive reading of
   GET /api/v1/admin/billing/alerts and the words the page shows. Pure, tested. */

export type AlertKind = "usage_spike" | "ai_cost_over_revenue" | "webhook_stuck" | "reconciliation_change";

export type BillingAlert =
  | { kind: "usage_spike"; organizationId: string; name: string; day: string; credits: number; baselineCredits: number; dailyAverage: number }
  | {
      kind: "ai_cost_over_revenue";
      organizationId: string;
      name: string;
      month: string;
      costMicros: number;
      costComplete: boolean;
      revenueMonthlyCents: number | null;
      interval: "month" | "year" | null;
    }
  | { kind: "webhook_stuck"; organizationId: string; name: string; count: number; oldestReceivedAt: string }
  | {
      kind: "reconciliation_change";
      organizationId: string;
      /** Null when the organization wasn't among those checked. */
      name: string | null;
      at: string;
      fromPlan: string | null;
      toPlan: string | null;
      fromPlanName: string | null;
      toPlanName: string | null;
    };

export type BillingAlerts = {
  asOf: string;
  thresholds: { spikeMultiple: number; spikeMinCredits: number; baselineDays: number; webhookStuckMinutes: number; freeCostLimitMicros: number };
  organizations: { checked: number; truncated: boolean; failed: number };
  costNotCompared: number;
  reconciliations: { limit: number; truncated: boolean };
  alerts: BillingAlert[];
  /** Rows the answer had that couldn't be read. */
  omitted: number;
};

export const ALERT_KINDS: AlertKind[] = ["usage_spike", "ai_cost_over_revenue", "webhook_stuck", "reconciliation_change"];

const ORGANIZATION_ID = /^[a-f0-9]{24}$/;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const PLAN_KEY = /^[a-z0-9_]{1,40}$/;

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const shortText = (value: unknown, max = 200): string | null =>
  typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null;
/** A full UTC timestamp, as the backend writes them ("2026-12-14T09:00:00.000Z"). */
const isoDate = (value: unknown): string | null =>
  typeof value === "string" && ISO_TIME.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
/** A calendar day that exists: 2026-02-31 is refused, not rolled over into March. */
const realDay = (value: unknown): string | null => {
  if (typeof value !== "string" || !DAY.test(value)) return null;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value ? value : null;
};
const intervalOf = (value: unknown): "month" | "year" | null | undefined =>
  value === "month" || value === "year" || value === null ? value : undefined;
const orgId = (value: unknown): string | null => (typeof value === "string" && ORGANIZATION_ID.test(value) ? value : null);
const planKey = (value: unknown): string | null => (typeof value === "string" && PLAN_KEY.test(value) ? value : null);

const alertOf = (entry: unknown): BillingAlert | null => {
  const row = objectOf(entry);
  const organizationId = orgId(row?.organizationId);
  if (!row || !organizationId) return null;
  const name = shortText(row.name);
  switch (row.kind) {
    case "usage_spike": {
      const day = realDay(row.day);
      const credits = count(row.credits);
      const baselineCredits = count(row.baselineCredits);
      const dailyAverage = amount(row.dailyAverage);
      return name && day && credits !== null && baselineCredits !== null && dailyAverage !== null
        ? { kind: "usage_spike", organizationId, name, day, credits, baselineCredits, dailyAverage }
        : null;
    }
    case "ai_cost_over_revenue": {
      const month = typeof row.month === "string" && MONTH.test(row.month) ? row.month : null;
      const costMicros = count(row.costMicros);
      const revenue = row.revenueMonthlyCents === null ? null : count(row.revenueMonthlyCents);
      if (!name || !month || costMicros === null || typeof row.costComplete !== "boolean") return null;
      const interval = intervalOf(row.interval);
      if ((row.revenueMonthlyCents !== null && revenue === null) || interval === undefined) return null;
      return { kind: "ai_cost_over_revenue", organizationId, name, month, costMicros, costComplete: row.costComplete, revenueMonthlyCents: revenue, interval };
    }
    case "webhook_stuck": {
      const stuck = count(row.count);
      const oldestReceivedAt = isoDate(row.oldestReceivedAt);
      return name && stuck && oldestReceivedAt ? { kind: "webhook_stuck", organizationId, name, count: stuck, oldestReceivedAt } : null;
    }
    case "reconciliation_change": {
      const at = isoDate(row.at);
      // Null only when the backend sent null: a value that can't be read drops the row (counted).
      const keyOrNull = (value: unknown): string | null | undefined => (value === null ? null : planKey(value) ?? undefined);
      const nameOrNull = (value: unknown, max: number): string | null | undefined => (value === null ? null : shortText(value, max) ?? undefined);
      const fields = {
        name: nameOrNull(row.name, 200), fromPlan: keyOrNull(row.fromPlan), toPlan: keyOrNull(row.toPlan),
        fromPlanName: nameOrNull(row.fromPlanName, 80), toPlanName: nameOrNull(row.toPlanName, 80),
      };
      if (!at || Object.values(fields).some((value) => value === undefined)) return null;
      const f = fields as Record<keyof typeof fields, string | null>;
      return { kind: "reconciliation_change", organizationId, at, ...f };
    }
    default:
      return null;
  }
};

/** The alerts, or null when the answer isn't one: the page then says it couldn't load. */
export const parseBillingAlerts = (value: unknown): BillingAlerts | null => {
  const data = objectOf(value);
  const thresholds = objectOf(data?.thresholds);
  const organizations = objectOf(data?.organizations);
  const reconciliations = objectOf(data?.reconciliations);
  if (!data || !thresholds || !organizations || !reconciliations || !Array.isArray(data.alerts) || data.alerts.length > 5_000) return null;
  // A flag that can't be read would hide "there were more": the answer is refused instead.
  if (typeof organizations.truncated !== "boolean" || typeof reconciliations.truncated !== "boolean") return null;
  const asOf = isoDate(data.asOf);
  const numbers = {
    spikeMultiple: amount(thresholds.spikeMultiple), spikeMinCredits: count(thresholds.spikeMinCredits),
    baselineDays: count(thresholds.baselineDays), webhookStuckMinutes: count(thresholds.webhookStuckMinutes),
    freeCostLimitMicros: count(thresholds.freeCostLimitMicros),
    checked: count(organizations.checked), failed: count(organizations.failed), costNotCompared: count(data.costNotCompared),
    reconciliationLimit: count(reconciliations.limit),
  };
  if (!asOf || Object.values(numbers).some((n) => n === null) || numbers.spikeMultiple === 0) return null;
  const n = numbers as Record<keyof typeof numbers, number>;
  const alerts = data.alerts.map(alertOf).filter((alert): alert is BillingAlert => alert !== null);
  return {
    asOf,
    thresholds: { spikeMultiple: n.spikeMultiple, spikeMinCredits: n.spikeMinCredits, baselineDays: n.baselineDays, webhookStuckMinutes: n.webhookStuckMinutes, freeCostLimitMicros: n.freeCostLimitMicros },
    organizations: { checked: n.checked, truncated: organizations.truncated, failed: n.failed },
    costNotCompared: n.costNotCompared,
    reconciliations: { limit: n.reconciliationLimit, truncated: reconciliations.truncated },
    alerts,
    omitted: data.alerts.length - alerts.length,
  };
};

export const ALERT_HEADINGS: Record<AlertKind, string> = {
  usage_spike: "Unusual AI usage",
  ai_cost_over_revenue: "AI costing more than the organization pays",
  webhook_stuck: "Stripe webhooks that didn't finish",
  reconciliation_change: "Plans the nightly Stripe check corrected",
};

/** "$0.05", "$149.60" or "$1,240": micro-dollars as dollars, cents kept below $1,000 so two
    close figures never read the same. */
export const dollarsLabel = (micros: number): string => {
  const dollars = micros / 1_000_000;
  const digits = dollars >= 1000 ? 0 : 2;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(dollars);
};

/** How a spike compares with the baseline: "11.3× the daily average of 40 credits",
    "against 3 credits in all" (an average under 0.1) or "with no AI use before". */
export const spikeRatioLabel = (credits: number, baselineCredits: number, baselineDays: number): string => {
  if (baselineCredits === 0) return "with no AI use before";
  const average = baselineCredits / baselineDays;
  if (average < 0.1) return `against ${baselineCredits.toLocaleString("en-US")} ${baselineCredits === 1 ? "credit" : "credits"} in all`;
  const rounded = Math.round(average * 10) / 10;
  return `${(credits / average).toFixed(1)}× the daily average of ${rounded.toLocaleString("en-US")} ${rounded === 1 ? "credit" : "credits"}`;
};

/** "the Starter plan", or the key when the catalog has no name for it; "no plan" for none. */
export const planLabel = (key: string | null, name: string | null): string => (key === null ? "no plan" : `the ${name ?? key} plan`);
