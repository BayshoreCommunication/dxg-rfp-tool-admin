// Plan management (ORG-603): shapes of /api/v1/admin/organization-plans and the wording the
// Organizations page shows. The backend owns the plan table; nothing here decides a limit.

import { countLabel } from "@/lib/plural";

export type PlanFeatures = {
  vendorResponses: boolean;
  proposalIntelligence: boolean;
};

export type PlanOption = {
  id: string;
  /** Proposals an organization may create on this plan; null is no limit. */
  proposalLimit: number | null;
  features: PlanFeatures;
};

export type PlanUsage = {
  created: number;
  limit: number | null;
  remaining: number | null;
  canCreate: boolean;
};

export type OrganizationPlanItem = {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string | null;
  plan: string;
  proposals: PlanUsage;
  features: PlanFeatures;
  /** Subscriptions phase 5b: present when the server reads billing; null when this row couldn't be read. */
  billing?: unknown;
};

/* Subscriptions phase 5b: billing status and use against limits on the list, and its filters. */
export type Meter = { used: number; limit: number | null };
export type BillingRow = {
  status: "none" | "active" | "past_due" | "canceled";
  renewsAt: string | null;
  cancelsAtPeriodEnd: boolean;
  graceEndsAt: string | null;
  period: string | null;
  usage: { proposals: Meter; aiCredits: Meter | null; seats: Meter };
};
export type ListFilters = { plan: string | null; billing: BillingFilter | null; usage: UsageFilter | null };
export const BILLING_FILTERS = [
  { value: "active", label: "Subscribed" },
  { value: "past_due", label: "Payment failed" },
  { value: "canceling", label: "Canceling" },
  { value: "none", label: "No active subscription" },
] as const;
export const USAGE_FILTERS = [
  { value: "near", label: "Near a limit (80%+)" },
  { value: "over", label: "At or over a limit" },
] as const;
export type BillingFilter = (typeof BILLING_FILTERS)[number]["value"];
export type UsageFilter = (typeof USAGE_FILTERS)[number]["value"];

/** The filters from the page address; anything else is dropped. A plan key is checked by shape only. */
export const listFiltersOf = (params: { plan?: unknown; billing?: unknown; usage?: unknown }): ListFilters => ({
  plan: typeof params.plan === "string" && /^[a-z][a-z0-9_]{1,39}$/.test(params.plan) ? params.plan : null,
  billing: BILLING_FILTERS.find((option) => option.value === params.billing)?.value ?? null,
  usage: USAGE_FILTERS.find((option) => option.value === params.usage)?.value ?? null,
});

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
const meterOf = (value: unknown): Meter | null => {
  const meter = objectOf(value);
  const used = whole(meter?.used);
  if (!meter || used === null) return null;
  if (meter.limit === null) return { used, limit: null };
  const limit = whole(meter.limit);
  return limit === null ? null : { used, limit };
};
const dateOf = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
const STATUSES = ["none", "active", "past_due", "canceled"] as const;

/** A list row's billing, read defensively; null when it's missing or isn't one. */
export const billingRowOf = (value: unknown): BillingRow | null => {
  const row = objectOf(value);
  const usage = objectOf(row?.usage);
  const status = STATUSES.find((entry) => entry === row?.status);
  const proposals = meterOf(usage?.proposals);
  const seats = meterOf(usage?.seats);
  if (!row || !usage || !status || !proposals || !seats) return null;
  return {
    status,
    renewsAt: dateOf(row.renewsAt),
    cancelsAtPeriodEnd: row.cancelsAtPeriodEnd === true,
    graceEndsAt: dateOf(row.graceEndsAt),
    period: typeof row.period === "string" && /^\d{4}-\d{2}$/.test(row.period) ? row.period : null,
    usage: { proposals, aiCredits: usage.aiCredits === null ? null : meterOf(usage.aiCredits), seats },
  };
};

/** Share of a limit used, 0 to 100 (capped); null for no limit or a limit of 0 (not on the plan). */
export const meterPercent = (meter: Meter): number | null =>
  meter.limit === null || meter.limit <= 0 ? null : Math.min(100, Math.round((meter.used / meter.limit) * 100));

/** "Subscribed", "Payment failed", "Canceling", "Canceled" or "No subscription". */
export const billingStatusLabel = (row: BillingRow): string => {
  if (row.status === "past_due") return "Payment failed";
  if (row.status === "active") return row.cancelsAtPeriodEnd ? "Canceling" : "Subscribed";
  if (row.status === "canceled") return "Canceled";
  return "No subscription";
};

export type PlanChange = {
  at: string;
  fromPlan: string | null;
  toPlan: string | null;
  note: string | null;
  changedBy: { id: string; name: string | null } | null;
};

export type OrganizationPlansPage = {
  organizations: OrganizationPlanItem[];
  plans: PlanOption[];
  pagination: {
    page: number;
    perPage: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  filters: { search: string; plan?: string | null; billing?: string | null; usage?: string | null };
  /** Phase 5b: with the near/over filter, how many organizations were checked and whether there were more. */
  scan?: { checked: number; truncated: boolean };
};

export type OrganizationPlanDetail = {
  organization: OrganizationPlanItem;
  plans: PlanOption[];
  history: PlanChange[];
  changed?: boolean;
};

export const PLAN_NOTE_MAX_LENGTH = 500;

const PLAN_LABELS: Record<string, string> = {
  free_trial: "Free trial",
  full_access: "Full access",
};

/** A plan added on the backend later still gets a readable name. */
export const planLabel = (plan: string | null | undefined): string => {
  if (!plan) return "Unknown plan";
  if (PLAN_LABELS[plan]) return PLAN_LABELS[plan];
  const words = plan.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown plan";
};

const proposals = (count: number) => countLabel(count, "proposal");

export const usageLabel = (usage: PlanUsage): string =>
  usage.limit === null
    ? `${proposals(usage.created)} created · no limit`
    : `${usage.created.toLocaleString("en-US")} of ${proposals(usage.limit)} created`;

/** Share of the limit used, 0 to 100; null when the plan has no limit. */
export const usagePercent = (usage: PlanUsage): number | null => {
  if (usage.limit === null) return null;
  if (usage.limit <= 0) return 100;
  return Math.min(100, Math.round((usage.created / usage.limit) * 100));
};

export const planLimitLabel = (plan: PlanOption): string =>
  plan.proposalLimit === null ? "No limit on proposals" : `Up to ${proposals(plan.proposalLimit)}`;

export const planFeaturesLabel = (features: PlanFeatures): string => {
  if (features.vendorResponses && features.proposalIntelligence) return "Vendor responses and proposal intelligence included";
  if (features.vendorResponses) return "Vendor responses included, proposal intelligence locked";
  if (features.proposalIntelligence) return "Proposal intelligence included, vendor responses locked";
  return "Vendor responses and proposal intelligence locked";
};

/* What staff are told before they confirm a change: the effect on this organization, in the
   order it matters. A change that takes something away says what is kept. */
export const planChangeEffects = (organization: OrganizationPlanItem, target: PlanOption): string[] => {
  const effects: string[] = [];
  const { created } = organization.proposals;
  if (target.proposalLimit === null) {
    effects.push("No limit on the number of proposals.");
  } else if (created >= target.proposalLimit) {
    effects.push(
      `Limited to ${proposals(target.proposalLimit)}. This organization has created ${created.toLocaleString("en-US")}, so it can't create more.`,
    );
  } else {
    effects.push(`Limited to ${proposals(target.proposalLimit)} (${created.toLocaleString("en-US")} created so far).`);
  }
  const features: Array<[keyof PlanFeatures, string]> = [
    ["vendorResponses", "Vendor responses"],
    ["proposalIntelligence", "Proposal intelligence"],
  ];
  let losesAccess = false;
  for (const [key, label] of features) {
    const before = organization.features[key];
    const after = target.features[key];
    if (before && !after) losesAccess = true;
    effects.push(
      after
        ? `${label}: ${before ? "stays unlocked" : "unlocked"}.`
        : `${label}: ${before ? "locked" : "stays locked"}.`,
    );
  }
  if (losesAccess) {
    effects.push("Existing proposals and vendor responses already received are kept. AI jobs already in progress will finish.");
  }
  effects.push("Takes effect right away. Nobody has to sign out.");
  return effects;
};

export const planChangeLine = (change: PlanChange): string =>
  `${planLabel(change.fromPlan)} → ${planLabel(change.toPlan)}`;
