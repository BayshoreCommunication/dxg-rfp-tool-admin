/* Subscriptions phase 5c: one organization's Usage and billing tab. A defensive reading of
   GET /api/v1/admin/organizations/:organizationId/billing and the words the tab shows. Pure, tested. */

import { billingRowOf, type BillingRow } from "@/lib/organizationPlans";

// The tab shows the same billing badge and meters as the Organizations list; it takes them from here
// so the content browser's components import nothing from the plan screens.
export { billingStatusLabel, meterPercent, type Meter } from "@/lib/organizationPlans";

export type UsageTotals = { runs: number; credits: number; inputTokens: number; outputTokens: number; costMicros: number | null };
export type StaffInvoice = {
  id: string;
  number: string | null;
  status: string;
  totalCents: number;
  amountPaidCents: number;
  currency: string;
  created: string;
  dashboardUrl: string;
};
export type OrganizationBilling = {
  organizationId: string;
  plan: { key: string; name: string; version: number | null; allowancePeriod: string };
  exempt: boolean;
  billing: BillingRow;
  interval: "month" | "year" | null;
  revenue: { monthlyCents: number; currency: string } | null;
  margin: { month: string; aiCostMicros: number | null; credits: number };
  usage: {
    from: string;
    to: string;
    byMonth: Array<{ month: string } & UsageTotals>;
    byFeature: Array<{ feature: string } & UsageTotals>;
    byMember: Array<{ actorUserMongoId: string | null; name: string | null } & UsageTotals>;
    total: UsageTotals;
    unpricedModels: string[];
    unratedRuns: number;
  };
  stripe: { dashboardUrl: string } | null;
  /** `omitted`: invoices Stripe listed that couldn't be read, so the table says it is short. */
  invoices: { available: true; items: StaffInvoice[]; omitted: number } | { available: false } | null;
};

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
const text = (value: unknown, max = 200): string | null =>
  typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null;
/** A signed whole number of cents: an invoice total can be negative after a credit. */
const signed = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER ? value : null;
const iso = (value: unknown): string | null => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const CURRENCY = /^[a-z]{3}$/;
/** Only Stripe's own dashboard: a link that leads anywhere else is dropped. */
const stripeUrl = (value: unknown): string | null =>
  typeof value === "string" && /^https:\/\/dashboard\.stripe\.com\/(test\/)?(customers|invoices)\/[A-Za-z0-9_]{1,255}$/.test(value) ? value : null;

const totalsOf = (value: unknown): UsageTotals | null => {
  const row = objectOf(value);
  const runs = whole(row?.runs);
  const credits = whole(row?.credits);
  const inputTokens = whole(row?.inputTokens);
  const outputTokens = whole(row?.outputTokens);
  const costMicros = row?.costMicros === null ? null : whole(row?.costMicros);
  if (runs === null || credits === null || inputTokens === null || outputTokens === null || costMicros === undefined) return null;
  if (row?.costMicros !== null && costMicros === null) return null;
  return { runs, credits, inputTokens, outputTokens, costMicros };
};
const rows = <T>(value: unknown, read: (entry: Record<string, unknown>, totals: UsageTotals) => T | null, max = 500): T[] =>
  (Array.isArray(value) ? value.slice(0, max) : []).flatMap((entry) => {
    const row = objectOf(entry);
    const totals = totalsOf(entry);
    const parsed = row && totals ? read(row, totals) : null;
    return parsed ? [parsed] : [];
  });

/** The tab's data, or null when the answer isn't one: the page then says it couldn't load. */
export const parseOrganizationBilling = (value: unknown, organizationId: string): OrganizationBilling | null => {
  const data = objectOf(value);
  const plan = objectOf(data?.plan);
  const margin = objectOf(data?.margin);
  const usage = objectOf(data?.usage);
  const billing = billingRowOf(data?.billing);
  const total = totalsOf(usage?.total);
  if (!data || data.organizationId !== organizationId || !plan || !margin || !usage || !billing || !total) return null;
  const key = text(plan.key, 40);
  const name = text(plan.name, 80);
  const month = typeof margin.month === "string" && MONTH.test(margin.month) ? margin.month : null;
  const credits = whole(margin.credits);
  const aiCostMicros = margin.aiCostMicros === null ? null : whole(margin.aiCostMicros);
  if (!key || !name || !month || credits === null || (margin.aiCostMicros !== null && aiCostMicros === null)) return null;
  const revenueRow = objectOf(data.revenue);
  const monthlyCents = whole(revenueRow?.monthlyCents);
  const currency = typeof revenueRow?.currency === "string" && CURRENCY.test(revenueRow.currency) ? revenueRow.currency : null;
  const stripe = stripeUrl(objectOf(data.stripe)?.dashboardUrl);
  const invoicesRow = objectOf(data.invoices);
  let invoices: OrganizationBilling["invoices"] = null;
  if (invoicesRow?.available === false) invoices = { available: false };
  if (invoicesRow?.available === true) {
    const listed = Array.isArray(invoicesRow.items) ? invoicesRow.items.slice(0, 100) : [];
    const items: StaffInvoice[] = listed.flatMap((entry) => {
        const invoice = objectOf(entry);
        const id = text(invoice?.id, 255);
        const status = text(invoice?.status, 40);
        const totalCents = signed(invoice?.totalCents);
        const amountPaidCents = whole(invoice?.amountPaidCents);
        const invoiceCurrency = typeof invoice?.currency === "string" && CURRENCY.test(invoice.currency) ? invoice.currency : null;
        const created = iso(invoice?.created);
        const dashboardUrl = stripeUrl(invoice?.dashboardUrl);
        return id && status && totalCents !== null && amountPaidCents !== null && invoiceCurrency && created && dashboardUrl
          ? [{ id, number: text(invoice?.number, 100), status, totalCents, amountPaidCents, currency: invoiceCurrency, created, dashboardUrl }]
          : [];
    });
    invoices = { available: true, items, omitted: listed.length - items.length };
  }
  return {
    organizationId,
    plan: { key, name, version: whole(plan.version), allowancePeriod: plan.allowancePeriod === "monthly" ? "monthly" : "lifetime" },
    exempt: data.exempt === true,
    billing,
    interval: data.interval === "month" || data.interval === "year" ? data.interval : null,
    revenue: monthlyCents !== null && currency ? { monthlyCents, currency } : null,
    margin: { month, aiCostMicros, credits },
    usage: {
      from: iso(usage.from) ?? "",
      to: iso(usage.to) ?? "",
      byMonth: rows(usage.byMonth, (row, totals) => (typeof row.month === "string" && MONTH.test(row.month) ? { month: row.month, ...totals } : null), 24),
      byFeature: rows(usage.byFeature, (row, totals) => { const feature = text(row.feature, 60); return feature ? { feature, ...totals } : null; }, 50),
      byMember: rows(usage.byMember, (row, totals) => ({
        actorUserMongoId: typeof row.actorUserMongoId === "string" && /^[a-f0-9]{24}$/.test(row.actorUserMongoId) ? row.actorUserMongoId : null,
        name: text(row.name, 120),
        ...totals,
      })),
      total,
      unpricedModels: (Array.isArray(usage.unpricedModels) ? usage.unpricedModels : []).flatMap((model) => { const m = text(model, 100); return m ? [m] : []; }).slice(0, 20),
      unratedRuns: whole(usage.unratedRuns) ?? 0,
    },
    stripe: stripe ? { dashboardUrl: stripe } : null,
    invoices,
  };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 2026" for "2026-12". */
export const shortMonth = (month: string): string => {
  const [year, index] = month.split("-").map(Number);
  return MONTHS[index - 1] ? `${MONTHS[index - 1]} ${year}` : month;
};
/** Money from cents, in the currency's own symbol ("$82.50", "$1,250"). */
export const centsLabel = (cents: number, currency: string): string => {
  const amount = cents / 100;
  const whole = Math.abs(amount) >= 100 || Number.isInteger(amount);
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency.toUpperCase()}`;
  }
};
/** Provider cost from micro-dollars: "$2.50", "$0.004", "Unknown" when a model had no price. */
export const costLabel = (micros: number | null): string => {
  if (micros === null) return "unknown";
  const dollars = micros / 1_000_000;
  if (dollars === 0) return "$0";
  if (dollars < 0.0001) return "under $0.0001";
  if (dollars < 0.01) return `$${dollars.toFixed(4).replace(/\.?0+$/, "")}`;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(dollars);
};
/** "Extraction" for "extraction", "Proposal intelligence" for "proposal_intelligence". */
export const featureLabel = (feature: string): string => {
  const words = feature.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Other";
};

/* The margin: what the organization pays this month (list price, USD only) less what its AI runs
   cost us. Null when there's nothing to compare: no price, a price in another currency, or a cost
   that isn't known. */
export const marginOf = (detail: OrganizationBilling): { revenueCents: number; costCents: number; marginCents: number; share: number | null } | null => {
  if (!detail.revenue || detail.revenue.currency !== "usd" || detail.margin.aiCostMicros === null) return null;
  const costCents = Math.round(detail.margin.aiCostMicros / 10_000);
  const marginCents = detail.revenue.monthlyCents - costCents;
  return {
    revenueCents: detail.revenue.monthlyCents,
    costCents,
    marginCents,
    share: detail.revenue.monthlyCents > 0 ? Math.round((marginCents / detail.revenue.monthlyCents) * 100) : null,
  };
};

const INVOICE_STATUS: Record<string, string> = { paid: "Paid", open: "Open", draft: "Draft", void: "Void", uncollectible: "Uncollectible" };
export const invoiceStatusLabel = (status: string): string => INVOICE_STATUS[status] ?? featureLabel(status);
