/* The plan catalog editor (subscriptions phase 2b): types for what the backend answers at
   /api/v1/admin/plan-catalog, the parsers that check them, the wording staff see, and the form
   helpers that turn what staff typed into a request body. Pure: no requests here. */

import { countLabel } from "@/lib/plural";

export const PLAN_KEY = /^[a-z][a-z0-9_]{1,39}$/;

/** The AI features a credit rate can price (backend USAGE_FEATURES), with the name staff see. */
export const CREDIT_FEATURES = [
  "proposal_context",
  "proposal_draft",
  "conversation_chat",
  "vendor_response_analyze",
  "platform_assistant",
  "vendor_requirement_facts",
] as const;
export const CREDIT_FEATURE_LABELS: Record<string, string> = {
  proposal_context: "Proposal context",
  proposal_draft: "Proposal drafting",
  conversation_chat: "Proposal chat",
  vendor_response_analyze: "Vendor response analysis",
  platform_assistant: "Assistant",
  vendor_requirement_facts: "Vendor requirement facts",
};

/** A datetime-local value read in the browser's own time zone, as UTC ISO; "" stays empty. */
export const localToIso = (local: string): string | null => {
  if (!local.trim()) return "";
  const at = new Date(local);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
};

/** Dates shown the same on the server render and in the browser. */
export const dateLabel = (value: string): string =>
  value ? `${new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC` : "—";

export const LIMIT_LABELS: Record<string, { label: string; noun: [string, string] }> = {
  proposals: { label: "Proposals", noun: ["proposal", "proposals"] },
  aiCredits: { label: "AI credits", noun: ["credit", "credits"] },
  seats: { label: "Seats", noun: ["seat", "seats"] },
  teams: { label: "Teams", noun: ["team", "teams"] },
};

export const FEATURE_LABELS: Record<string, string> = {
  vendorResponses: "Vendor responses",
  proposalIntelligence: "Proposal intelligence",
  sendToVendors: "Send to vendors",
  assistant: "Assistant",
  investmentGuidance: "Investment guidance",
  microsoftSso: "Microsoft sign-in",
  support: "Support",
};

/** How a check runs (subscriptions phase 2c): "always" (enforced before 2c, no switch),
    "report_only" (records what it would refuse, refuses nothing) or "enforce". */
export type CheckMode = "always" | "report_only" | "enforce";
export type RegistryEntry = { key: string; enforced: boolean; mode: CheckMode };
export type EnforcementGate = (typeof ENFORCEMENT_GATES)[number];
export type EnforcementSwitch = { gate: EnforcementGate; mode: "report_only" | "enforce"; updatedAt: string | null };

/** The checks staff switch between report_only and enforce. Every one starts report_only. */
export const ENFORCEMENT_GATES = [
  "proposals", "aiCredits", "seats", "teams",
  "sendToVendors", "assistant", "investmentGuidance", "microsoftSso", "support",
] as const;
export const isEnforcementGate = (value: unknown): value is EnforcementGate =>
  typeof value === "string" && (ENFORCEMENT_GATES as readonly string[]).includes(value);

/** What each switch checks, and what turning it on does, in plain words. */
export const ENFORCEMENT_LABELS: Record<EnforcementGate, { name: string; checks: string; whenOn: string }> = {
  proposals: {
    name: "Monthly proposals",
    checks: "Creating a proposal past a monthly allowance. Lifetime allowances are always enforced.",
    whenOn: "Organizations on a monthly plan can't create a proposal once they've used this month's allowance.",
  },
  aiCredits: {
    name: "AI credits",
    checks: "Every AI request, against the credits the plan includes plus staff adjustments.",
    whenOn: "AI requests are refused for an organization that has used the credits its plan includes, plus any adjustments.",
  },
  seats: {
    name: "Seats",
    checks: "Accepting an invitation and reactivating a member. Members already in are never removed.",
    whenOn: "Invitations can't be accepted, and members can't be reactivated, once every seat on the plan is taken. Nobody already in is removed.",
  },
  teams: {
    name: "Teams",
    checks: "Creating a team. Existing teams are never archived.",
    whenOn: "Organizations can't create a team once they have as many as their plan includes. Existing teams stay.",
  },
  sendToVendors: {
    name: "Send to vendors",
    checks: "Sending vendor invitation emails.",
    whenOn: "Organizations whose plan doesn't include Send to vendors can't send vendor invitation emails.",
  },
  assistant: {
    name: "Assistant",
    checks: "Starting an assistant conversation and asking a question.",
    whenOn: "Organizations whose plan doesn't include the Assistant can't start a conversation or ask a question. Past conversations stay readable.",
  },
  investmentGuidance: {
    name: "Investment guidance",
    checks: "Generating an investment guidance report.",
    whenOn: "Organizations whose plan doesn't include Investment guidance can't generate a report.",
  },
  microsoftSso: {
    name: "Microsoft sign-in",
    checks: "Saving or testing a company sign-in connection. Turning it off is always allowed.",
    whenOn: "Organizations whose plan doesn't include Microsoft sign-in can't save or test a connection. Turning it off stays allowed.",
  },
  support: {
    name: "Support",
    checks: "Opening a new support ticket. Replies are always allowed.",
    whenOn: "Organizations whose plan doesn't include Support can't open a new ticket. Replies to open tickets stay allowed.",
  },
};

/** A reason for turning a check on: it changes what every customer can do, so it says more. */
export const ENFORCE_REASON_MIN = 10;
export const REPORT_REASON_MIN = 3;

/** What's still missing before a switch change can be sent, or null when it can be. */
export const switchMissing = (input: { target: "report_only" | "enforce"; reason: string; typed: string; name: string }): string | null => {
  const min = input.target === "enforce" ? ENFORCE_REASON_MIN : REPORT_REASON_MIN;
  const reason = input.reason.trim();
  if (reason.length < min || reason.length > 500) return `Give a reason of ${min} to 500 characters.`;
  if (input.target === "enforce" && input.typed.trim() !== input.name) return `Type ${input.name} exactly to confirm.`;
  return null;
};

/** Subscriptions phase 3b (D7): days an organization keeps its plan after a failed payment. */
export const GRACE_DAYS_MAX = 60;
export const GRACE_REASON_MIN = 10;
export const parseGraceDays = (value: unknown): number | null => {
  const days = isRecord(value) ? value.graceDays : undefined;
  return typeof days === "number" && Number.isInteger(days) && days >= 0 && days <= GRACE_DAYS_MAX ? days : null;
};
/** What's still missing before a grace period change can be sent, or null when it can be. */
export const graceMissing = (input: { days: string; reason: string; current: number }): string | null => {
  const raw = input.days.trim();
  const days = /^\d{1,2}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(days) || days > GRACE_DAYS_MAX) return `Enter a whole number of days from 0 to ${GRACE_DAYS_MAX}.`;
  if (days === input.current) return `The grace period is already ${input.current} ${input.current === 1 ? "day" : "days"}.`;
  const reason = input.reason.trim();
  if (reason.length < GRACE_REASON_MIN || reason.length > 500) return `Give a reason of ${GRACE_REASON_MIN} to 500 characters.`;
  return null;
};

export const MODE_LABELS: Record<CheckMode, string> = { always: "Always enforced", report_only: "Report only", enforce: "Enforced" };
export type PlanVersion = {
  version: number;
  status: "draft" | "published";
  allowancePeriod: "lifetime" | "monthly";
  limits: Record<string, number | null>;
  features: Record<string, boolean>;
  priceMonthlyCents: number | null;
  priceYearlyCents: number | null;
  currency: string;
  note: string | null;
  publishedAt: string | null;
};
export type CatalogPlan = {
  key: string;
  name: string;
  visibility: "public" | "hidden";
  sortOrder: number;
  retiredAt: string | null;
  versions: PlanVersion[];
};
export type CreditRule = { id: string; feature: string; unit: string; credits: number; reserveCredits: number; effectiveFrom: string; note: string | null };
export type ModelPrice = { id: string; provider: string; model: string; inputMicrosPerMillion: number; outputMicrosPerMillion: number; effectiveFrom: string };
export type PlanCatalog = {
  registry: { limits: RegistryEntry[]; features: RegistryEntry[] };
  enforcement: EnforcementSwitch[];
  plans: CatalogPlan[];
  creditRules: CreditRule[];
  modelPrices: ModelPrice[];
};
export type PublishPreview = {
  plan: string;
  draftVersion: number;
  currentVersion: number | null;
  allowancePeriod: "lifetime" | "monthly";
  diff: {
    limits: { key: string; from: number | null; to: number | null; lowered: boolean }[];
    featuresRemoved: string[];
    featuresAdded: string[];
  };
  organizations: { total: number; byVersion: { version: number | null; organizations: number }[] };
  overLowered: { key: string; limit: number; organizationsOver: number | null }[];
  publishable: boolean;
};
export type CatalogChange = {
  id: string;
  action: string;
  planKey: string | null;
  planVersion: number | null;
  reason: string;
  createdAt: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);
const int = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const dateText = (value: unknown): string | null => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null);

const parseLimits = (value: unknown): Record<string, number | null> | null => {
  if (!isRecord(value)) return null;
  const out: Record<string, number | null> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (raw === null) out[key] = null;
    else if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0) out[key] = raw;
    else return null;
  }
  return out;
};
const parseFeatures = (value: unknown): Record<string, boolean> | null => {
  if (!isRecord(value)) return null;
  const out: Record<string, boolean> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw !== "boolean") return null;
    out[key] = raw;
  }
  return out;
};

const parseVersion = (value: unknown): PlanVersion | null => {
  if (!isRecord(value)) return null;
  const version = int(value.version);
  const limits = parseLimits(value.limits);
  const features = parseFeatures(value.features);
  if (version === null || !limits || !features) return null;
  if (value.status !== "draft" && value.status !== "published") return null;
  if (value.allowancePeriod !== "lifetime" && value.allowancePeriod !== "monthly") return null;
  return {
    version,
    status: value.status,
    allowancePeriod: value.allowancePeriod,
    limits,
    features,
    priceMonthlyCents: int(value.priceMonthlyCents),
    priceYearlyCents: int(value.priceYearlyCents),
    currency: str(value.currency) ?? "usd",
    note: str(value.note),
    publishedAt: dateText(value.publishedAt),
  };
};

const parseRegistry = (value: unknown): RegistryEntry[] | null => {
  if (!Array.isArray(value)) return null;
  const entries = value.map((entry) => {
    if (!isRecord(entry) || !str(entry.key) || typeof entry.enforced !== "boolean") return null;
    // An older backend sends no mode: an enforced check then counts as "always".
    const mode: CheckMode = entry.mode === "always" || entry.mode === "report_only" || entry.mode === "enforce"
      ? entry.mode : entry.enforced ? "always" : "report_only";
    return { key: entry.key as string, enforced: entry.enforced, mode };
  });
  return entries.every(Boolean) ? (entries as RegistryEntry[]) : null;
};

/** The switches as the backend answered them; anything unreadable is left out (shown as missing). */
export const parseEnforcement = (value: unknown): EnforcementSwitch[] =>
  (Array.isArray(value) ? value : []).flatMap((entry): EnforcementSwitch[] =>
    isRecord(entry) && isEnforcementGate(entry.gate) && (entry.mode === "report_only" || entry.mode === "enforce")
      ? [{ gate: entry.gate, mode: entry.mode, updatedAt: dateText(entry.updatedAt) }]
      : []);

/** The catalog as the backend answered it, or null when the answer isn't one. */
export const parseCatalog = (data: unknown): PlanCatalog | null => {
  if (!isRecord(data) || !isRecord(data.registry) || !Array.isArray(data.plans)) return null;
  const limits = parseRegistry(data.registry.limits);
  const features = parseRegistry(data.registry.features);
  if (!limits || !features) return null;
  const plans: CatalogPlan[] = [];
  for (const raw of data.plans) {
    if (!isRecord(raw) || !str(raw.key) || !str(raw.name) || !Array.isArray(raw.versions)) return null;
    if (raw.visibility !== "public" && raw.visibility !== "hidden") return null;
    const versions = raw.versions.map(parseVersion);
    if (!versions.every(Boolean)) return null;
    plans.push({
      key: raw.key as string,
      name: raw.name as string,
      visibility: raw.visibility,
      sortOrder: int(raw.sortOrder) ?? 0,
      retiredAt: dateText(raw.retiredAt),
      versions: (versions as PlanVersion[]).sort((a, b) => b.version - a.version),
    });
  }
  const creditRules = (Array.isArray(data.creditRules) ? data.creditRules : []).filter(isRecord).map((rule): CreditRule => ({
    id: str(rule.id) ?? "", feature: str(rule.feature) ?? "", unit: str(rule.unit) ?? "", credits: int(rule.credits) ?? 0,
    reserveCredits: int(rule.reserveCredits) ?? 0, effectiveFrom: dateText(rule.effectiveFrom) ?? "", note: str(rule.note),
  }));
  const modelPrices = (Array.isArray(data.modelPrices) ? data.modelPrices : []).filter(isRecord).map((price): ModelPrice => ({
    id: str(price.id) ?? "", provider: str(price.provider) ?? "", model: str(price.model) ?? "",
    inputMicrosPerMillion: int(price.inputMicrosPerMillion) ?? 0, outputMicrosPerMillion: int(price.outputMicrosPerMillion) ?? 0,
    effectiveFrom: dateText(price.effectiveFrom) ?? "",
  }));
  const enforcement = parseEnforcement(data.enforcement);
  return { registry: { limits, features }, enforcement, plans, creditRules, modelPrices };
};

export const parsePreview = (data: unknown): PublishPreview | null => {
  if (!isRecord(data) || !isRecord(data.diff) || !isRecord(data.organizations)) return null;
  const draftVersion = int(data.draftVersion);
  if (draftVersion === null || !str(data.plan) || typeof data.publishable !== "boolean") return null;
  if (!Array.isArray(data.diff.limits) || !Array.isArray(data.diff.featuresRemoved) || !Array.isArray(data.diff.featuresAdded)) return null;
  if (!Array.isArray(data.organizations.byVersion) || !Array.isArray(data.overLowered)) return null;
  return {
    plan: data.plan as string,
    draftVersion,
    currentVersion: int(data.currentVersion),
    allowancePeriod: data.allowancePeriod === "monthly" ? "monthly" : "lifetime",
    diff: {
      limits: data.diff.limits.filter(isRecord).map((change) => ({
        key: str(change.key) ?? "", from: int(change.from), to: int(change.to), lowered: change.lowered === true,
      })),
      featuresRemoved: data.diff.featuresRemoved.filter((key): key is string => typeof key === "string"),
      featuresAdded: data.diff.featuresAdded.filter((key): key is string => typeof key === "string"),
    },
    organizations: {
      total: int(data.organizations.total) ?? 0,
      byVersion: data.organizations.byVersion.filter(isRecord).map((group) => ({ version: int(group.version), organizations: int(group.organizations) ?? 0 })),
    },
    overLowered: data.overLowered.filter(isRecord).map((entry) => ({
      key: str(entry.key) ?? "", limit: int(entry.limit) ?? 0, organizationsOver: int(entry.organizationsOver),
    })),
    publishable: data.publishable,
  };
};

export const parseHistory = (data: unknown): CatalogChange[] | null => {
  if (!isRecord(data) || !Array.isArray(data.changes)) return null;
  return data.changes.filter(isRecord).map((change) => ({
    id: str(change.id) ?? "",
    action: str(change.action) ?? "",
    planKey: str(change.planKey),
    planVersion: int(change.planVersion),
    reason: str(change.reason) ?? "",
    createdAt: dateText(change.createdAt) ?? "",
  }));
};

export const draftOf = (plan: CatalogPlan): PlanVersion | null => plan.versions.find((version) => version.status === "draft") ?? null;
export const currentOf = (plan: CatalogPlan): PlanVersion | null => plan.versions.find((version) => version.status === "published") ?? null;

export const limitLabel = (key: string, value: number | null | undefined): string => {
  if (value === null) return "Unlimited";
  if (value === undefined) return "Not set";
  const noun = LIMIT_LABELS[key]?.noun ?? ["", ""];
  return countLabel(value, noun[0], noun[1]).trim();
};

export const priceLabel = (cents: number | null, currency = "usd"): string =>
  cents === null ? "—" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: currency.toUpperCase() });

export const CHANGE_LABELS: Record<string, string> = {
  plan_created: "Plan created",
  plan_updated: "Plan settings changed",
  draft_saved: "Draft saved",
  draft_discarded: "Draft discarded",
  version_published: "Version published",
  organizations_moved: "Organizations moved",
  credit_rule_added: "Credit rate added",
  model_price_added: "Model price added",
  enforcement_changed: "Check switched",
  stripe_price_recorded: "Stripe price recorded",
  billing_setting_changed: "Grace period changed",
};

/** What staff are told for each refusal the backend can give; its message text is never shown. */
const REFUSALS: Record<string, string> = {
  INVALID_CATALOG_EDIT: "Some values weren't accepted. Check every field and try again.",
  PLAN_KEY_TAKEN: "A plan with this key already exists. Keys can't be reused.",
  PLAN_NOT_FOUND: "That plan or draft no longer exists. Reload the page.",
  NO_DRAFT: "This plan has no draft. Reload the page.",
  DRAFT_CHANGED: "The draft changed since you reviewed it. Review it again before publishing.",
  MONTHLY_NOT_ENFORCED: "This server doesn't count monthly allowances yet, so a monthly version can't be published.",
  FALLBACK_PLAN_REQUIRED: "The free trial must stay available with a lifetime allowance.",
  NO_PUBLISHED_VERSION: "This plan has no published version yet.",
  CATALOG_CONFLICT: "That already exists. Reload and try again.",
  CATALOG_IMMUTABLE: "Published versions and plan keys can't be changed. Save a new draft instead.",
  PLAN_CATALOG_FORBIDDEN: "Only RFPilot staff can edit plans.",
  INVALID_GRACE_DAYS: "The grace period is a whole number of days from 0 to 60.",
};
const STATUS_REFUSALS: Record<number, string> = {
  401: "Your session has ended. Sign in again.",
  403: "Only RFPilot staff can edit plans.",
  429: "Too many changes in a short time. Wait a few minutes and try again.",
};
export const refusalText = (status: number, code: unknown, write: boolean): string =>
  (typeof code === "string" && REFUSALS[code]) ||
  STATUS_REFUSALS[status] ||
  (write ? "The change may or may not have been saved. Reload the page to check before trying again." : "The plan catalog couldn't be loaded. Try again.");

export type DraftForm = {
  allowancePeriod: "lifetime" | "monthly";
  limits: Record<string, { unlimited: boolean; value: string }>;
  features: Record<string, boolean>;
  priceMonthly: string;
  priceYearly: string;
  note: string;
  reason: string;
};

/** A form filled from a version (the draft, or the current version to start a new draft). */
export const formFrom = (registry: PlanCatalog["registry"], version: PlanVersion | null): DraftForm => ({
  allowancePeriod: version?.allowancePeriod ?? "lifetime",
  limits: Object.fromEntries(registry.limits.map(({ key }) => {
    const value = version?.limits[key];
    return [key, { unlimited: value === null, value: typeof value === "number" ? String(value) : "0" }];
  })),
  features: Object.fromEntries(registry.features.map(({ key }) => [key, version?.features[key] === true])),
  priceMonthly: version?.priceMonthlyCents == null ? "" : (version.priceMonthlyCents / 100).toFixed(2),
  priceYearly: version?.priceYearlyCents == null ? "" : (version.priceYearlyCents / 100).toFixed(2),
  note: version?.note ?? "",
  reason: "",
});

const cents = (text: string, label: string): { ok: true; value: number | null } | { ok: false; error: string } => {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(trimmed)) return { ok: false, error: `Enter the ${label} price in dollars, such as 99 or 99.50.` };
  return { ok: true, value: Math.round(Number(trimmed) * 100) };
};

/** The request body for saving a draft, or what to fix first. */
export const draftBody = (
  registry: PlanCatalog["registry"],
  form: DraftForm,
): { ok: true; body: Record<string, unknown> } | { ok: false; error: string } => {
  const limits: Record<string, number | null> = {};
  for (const { key } of registry.limits) {
    const entry = form.limits[key];
    if (!entry) return { ok: false, error: `Set the ${LIMIT_LABELS[key]?.label ?? key} limit.` };
    if (entry.unlimited) { limits[key] = null; continue; }
    if (!/^\d{1,8}$/.test(entry.value.trim())) return { ok: false, error: `${LIMIT_LABELS[key]?.label ?? key}: enter a whole number, or choose unlimited.` };
    limits[key] = Number(entry.value.trim());
  }
  const monthly = cents(form.priceMonthly, "monthly");
  if (!monthly.ok) return monthly;
  const yearly = cents(form.priceYearly, "yearly");
  if (!yearly.ok) return yearly;
  const reason = form.reason.trim();
  if (reason.length < 3 || reason.length > 500) return { ok: false, error: "Say why you're making this change (3–500 characters)." };
  if (form.note.trim().length > 500) return { ok: false, error: "The note is at most 500 characters." };
  return {
    ok: true,
    body: {
      allowancePeriod: form.allowancePeriod,
      limits,
      features: Object.fromEntries(registry.features.map(({ key }) => [key, form.features[key] === true])),
      priceMonthlyCents: monthly.value,
      priceYearlyCents: yearly.value,
      currency: "usd",
      note: form.note.trim() || null,
      reason,
    },
  };
};
