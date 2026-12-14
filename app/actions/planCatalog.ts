"use server";

import { revalidatePath } from "next/cache";
import { BACKEND_URL } from "@/lib/config";
import {
  CREDIT_FEATURES,
  ENFORCE_REASON_MIN,
  GRACE_DAYS_MAX,
  GRACE_REASON_MIN,
  isEnforcementGate,
  parseGraceDays,
  PLAN_KEY,
  parseCatalog,
  parseHistory,
  parsePreview,
  refusalText,
  type CatalogChange,
  type PlanCatalog,
  type PublishPreview,
} from "@/lib/planCatalog";
import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import { checkStaffAdmin } from "@/lib/server/staffAdmin";

/* The plan catalog editor (subscriptions phase 2b): RFPilot staff create plans, save and publish
   versions, retire plans, and add credit rates and model prices. These are platform records,
   not a customer organization's, so they live at /plans, outside the organization pages and
   their read-only rules. An exported server action is a public endpoint: every one checks the
   signed-in session is a staff admin, checks the plan key, and rebuilds the request body from
   checked fields before asking the backend once. The backend checks the account again and
   records every change with its reason. Refusals map to fixed wording (lib/planCatalog.ts);
   backend message text is never shown. A write with no readable answer "may or may not have
   been saved". */

const API = `${BACKEND_URL}/api/v1/admin/plan-catalog`;

/** `status` is the backend's HTTP status when it answered; absent when it didn't (network, timeout). */
export type CatalogResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string; status?: number };

const fieldsOf = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : null;
};

/** A checked reason (3 to 500 characters), or null. */
const reasonOf = (value: unknown): string | null => {
  const reason = text(value, 500);
  return reason && reason.length >= 3 ? reason : null;
};
const intIn = (value: unknown, min: number, max: number): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;
const invalid = (error: string): CatalogResult<never> => ({ ok: false, error });
const NO_REASON = invalid("Say why you're making this change (3–500 characters).");
/** A date the browser already converted to UTC: a full ISO time ending in Z. */
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
const effectiveFromOf = (value: unknown): { ok: true; value: string | undefined } | { ok: false } => {
  if (value === undefined || value === null || value === "") return { ok: true, value: undefined };
  return typeof value === "string" && ISO_UTC.test(value) && !Number.isNaN(Date.parse(value)) ? { ok: true, value } : { ok: false };
};

const staffRefusal = async (): Promise<CatalogResult<never> | null> => {
  const staff = await checkStaffAdmin();
  if (staff === "staff") return null;
  return { ok: false, error: staff === "signed_out" ? "Your session has ended. Sign in again." : "Only RFPilot staff can edit plans.", code: staff };
};

const ask = async <T>(
  path: string,
  init: { method: "GET" } | { method: "POST" | "PUT" | "PATCH"; body: Record<string, unknown> },
  parse: (data: unknown) => T | null,
): Promise<CatalogResult<T>> => {
  const write = init.method !== "GET";
  const unknown: CatalogResult<T> = { ok: false, error: refusalText(0, null, write) };
  try {
    const response = await authenticatedBackendFetch(`${API}${path}`, {
      method: init.method,
      headers: write ? { Accept: "application/json", "Content-Type": "application/json" } : { Accept: "application/json" },
      cache: "no-store",
      ...(write ? { body: JSON.stringify(init.body) } : {}),
    });
    const body = (await response.json().catch(() => null)) as { data?: unknown; code?: unknown } | null;
    if (!response.ok) {
      return { ok: false, error: refusalText(response.status, body?.code, write), status: response.status, ...(typeof body?.code === "string" ? { code: body.code } : {}) };
    }
    const data = parse(body?.data);
    return data === null ? unknown : { ok: true, data };
  } catch {
    return unknown;
  }
};

const catalogFrom = (data: unknown): PlanCatalog | null => parseCatalog(fieldsOf(data).catalog ?? data);
const planPath = (key: string) => `/plans/${encodeURIComponent(key)}`;
const badKey: CatalogResult<never> = { ok: false, error: "That isn't a plan key." };
const refresh = (key?: string) => {
  revalidatePath("/plans");
  if (key) revalidatePath(`/plans/${key}`);
};

export async function getPlanCatalogAction(): Promise<CatalogResult<PlanCatalog>> {
  return (await staffRefusal()) ?? ask("", { method: "GET" }, parseCatalog);
}

export async function getPlanCatalogHistoryAction(): Promise<CatalogResult<CatalogChange[]>> {
  return (await staffRefusal()) ?? ask("/history?limit=100", { method: "GET" }, parseHistory);
}

export async function createPlanAction(input: unknown): Promise<CatalogResult<PlanCatalog>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  const fields = fieldsOf(input);
  const key = text(fields.key, 40);
  if (!key || !PLAN_KEY.test(key)) return badKey;
  const name = text(fields.name, 80);
  const sortOrder = intIn(fields.sortOrder, 0, 10_000);
  const reason = reasonOf(fields.reason);
  if (!name) return invalid("Give the plan a name of up to 80 characters.");
  if (sortOrder === null) return invalid("The order is a whole number from 0 to 10,000.");
  if (!reason) return NO_REASON;
  const result = await ask("/plans", {
    method: "POST",
    body: { key, name, visibility: fields.visibility === "public" ? "public" : "hidden", sortOrder, reason },
  }, catalogFrom);
  if (result.ok) refresh();
  return result;
}

export async function updatePlanAction(planKey: string, input: unknown): Promise<CatalogResult<PlanCatalog>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  if (!PLAN_KEY.test(String(planKey))) return badKey;
  const fields = fieldsOf(input);
  const name = text(fields.name, 80);
  const sortOrder = intIn(fields.sortOrder, 0, 10_000);
  const reason = reasonOf(fields.reason);
  if (!name) return invalid("Give the plan a name of up to 80 characters.");
  if (sortOrder === null) return invalid("The order is a whole number from 0 to 10,000.");
  // Never defaulted: a call without it must not un-retire a plan.
  if (typeof fields.retired !== "boolean") return invalid("Say whether the plan is retired.");
  if (!reason) return NO_REASON;
  const result = await ask(planPath(planKey), {
    method: "PATCH",
    body: { name, visibility: fields.visibility === "public" ? "public" : "hidden", sortOrder, retired: fields.retired, reason },
  }, catalogFrom);
  if (result.ok) refresh(planKey);
  return result;
}

const LIMIT_KEYS = /^[A-Za-z]{1,40}$/;
const cleanLimits = (value: unknown): Record<string, number | null> =>
  Object.fromEntries(Object.entries(fieldsOf(value))
    .filter(([key, raw]) => LIMIT_KEYS.test(key) && (raw === null || (typeof raw === "number" && Number.isInteger(raw) && raw >= 0)))
    .map(([key, raw]) => [key, raw as number | null]));
const cleanFeatures = (value: unknown): Record<string, boolean> =>
  Object.fromEntries(Object.entries(fieldsOf(value)).filter(([key, raw]) => LIMIT_KEYS.test(key) && typeof raw === "boolean").map(([key, raw]) => [key, raw as boolean]));
const cleanCents = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null);

export async function saveDraftAction(planKey: string, input: unknown): Promise<CatalogResult<PlanCatalog>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  if (!PLAN_KEY.test(String(planKey))) return badKey;
  const fields = fieldsOf(input);
  const reason = reasonOf(fields.reason);
  if (!reason) return NO_REASON;
  const result = await ask(`${planPath(planKey)}/draft`, {
    method: "PUT",
    body: {
      allowancePeriod: fields.allowancePeriod === "monthly" ? "monthly" : "lifetime",
      limits: cleanLimits(fields.limits),
      features: cleanFeatures(fields.features),
      priceMonthlyCents: cleanCents(fields.priceMonthlyCents),
      priceYearlyCents: cleanCents(fields.priceYearlyCents),
      currency: "usd",
      note: text(fields.note, 500) || null,
      reason,
    },
  }, catalogFrom);
  if (result.ok) refresh(planKey);
  return result;
}

export async function discardDraftAction(planKey: string, input: unknown): Promise<CatalogResult<PlanCatalog>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  if (!PLAN_KEY.test(String(planKey))) return badKey;
  const reason = reasonOf(fieldsOf(input).reason);
  if (!reason) return NO_REASON;
  const result = await ask(`${planPath(planKey)}/draft/discard`, { method: "POST", body: { reason } }, catalogFrom);
  if (result.ok) refresh(planKey);
  return result;
}

export async function previewDraftAction(planKey: string): Promise<CatalogResult<PublishPreview>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  if (!PLAN_KEY.test(String(planKey))) return badKey;
  return ask(`${planPath(planKey)}/draft/preview`, { method: "GET" }, parsePreview);
}

export type PublishOutcome = { version: number; held: number; moved: number | null };
export async function publishDraftAction(planKey: string, input: unknown): Promise<CatalogResult<PublishOutcome>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  if (!PLAN_KEY.test(String(planKey))) return badKey;
  const fields = fieldsOf(input);
  const version = intIn(fields.version, 1, 1_000_000);
  if (version === null) return invalid("Review the draft before publishing.");
  const reason = reasonOf(fields.reason);
  if (!reason) return NO_REASON;
  const result = await ask(`${planPath(planKey)}/publish`, {
    method: "POST",
    body: { version, mode: fields.mode === "now" ? "now" : "at_renewal", reason },
  }, (data) => {
    const answer = fieldsOf(data);
    const published = fieldsOf(answer.published);
    if (typeof published.version !== "number" || typeof answer.held !== "number") return null;
    return { version: published.version, held: answer.held, moved: typeof answer.moved === "number" ? answer.moved : null };
  });
  if (result.ok) refresh(planKey);
  return result;
}

export async function moveOrganizationsAction(planKey: string, input: unknown): Promise<CatalogResult<{ version: number; moved: number }>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  if (!PLAN_KEY.test(String(planKey))) return badKey;
  const reason = reasonOf(fieldsOf(input).reason);
  if (!reason) return NO_REASON;
  const result = await ask(`${planPath(planKey)}/move-organizations`, { method: "POST", body: { reason } }, (data) => {
    const answer = fieldsOf(data);
    return typeof answer.version === "number" && typeof answer.moved === "number" ? { version: answer.version, moved: answer.moved } : null;
  });
  if (result.ok) refresh(planKey);
  return result;
}

export async function addCreditRuleAction(input: unknown): Promise<CatalogResult<PlanCatalog>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  const fields = fieldsOf(input);
  const feature = typeof fields.feature === "string" && (CREDIT_FEATURES as readonly string[]).includes(fields.feature) ? fields.feature : null;
  const credits = typeof fields.credits === "number" && Number.isFinite(fields.credits) && fields.credits >= 0 && fields.credits <= 1_000_000 &&
    Math.round(fields.credits * 1000) === fields.credits * 1000 ? fields.credits : null;
  const reserveCredits = intIn(fields.reserveCredits ?? 0, 0, 1_000_000);
  const from = effectiveFromOf(fields.effectiveFrom);
  const reason = reasonOf(fields.reason);
  if (!feature) return invalid("Choose an AI feature.");
  if (credits === null) return invalid("Credits are a number from 0 to 1,000,000 with at most 3 decimals.");
  if (reserveCredits === null) return invalid("Credits held per call are a whole number from 0 to 1,000,000.");
  if (!from.ok) return invalid("Enter the start date and time again.");
  if (!reason) return NO_REASON;
  const result = await ask("/credit-rules", {
    method: "POST",
    body: {
      feature,
      unit: fields.unit === "thousand_tokens" ? "thousand_tokens" : "run",
      credits,
      reserveCredits,
      effectiveFrom: from.value,
      note: text(fields.note, 500) || null,
      reason,
    },
  }, catalogFrom);
  if (result.ok) refresh();
  return result;
}

export async function addModelPriceAction(input: unknown): Promise<CatalogResult<PlanCatalog>> {
  const refused = await staffRefusal();
  if (refused) return refused;
  const fields = fieldsOf(input);
  const model = typeof fields.model === "string" && /^[A-Za-z0-9._:/-]{1,200}$/.test(fields.model.trim()) ? fields.model.trim() : null;
  const inputMicros = intIn(fields.inputMicrosPerMillion, 0, 1_000_000_000_000);
  const outputMicros = intIn(fields.outputMicrosPerMillion, 0, 1_000_000_000_000);
  const from = effectiveFromOf(fields.effectiveFrom);
  const reason = reasonOf(fields.reason);
  if (!model) return invalid("Enter the model's name as the provider writes it (letters, digits and . _ : / -).");
  if (inputMicros === null || outputMicros === null) return invalid("Prices are whole numbers of micro-dollars per million tokens.");
  if (!from.ok) return invalid("Enter the start date and time again.");
  if (!reason) return NO_REASON;
  const result = await ask("/model-prices", {
    method: "POST",
    body: {
      provider: "openai",
      model,
      inputMicrosPerMillion: inputMicros,
      outputMicrosPerMillion: outputMicros,
      effectiveFrom: from.value,
      reason,
    },
  }, catalogFrom);
  if (result.ok) refresh();
  return result;
}

/** Switches one check between "report_only" (record what it would refuse) and "enforce" (phase 2c). */
export async function setEnforcementAction(gate: string, input: unknown): Promise<CatalogResult<PlanCatalog>> {
  const refusal = await staffRefusal();
  if (refusal) return refusal;
  if (!isEnforcementGate(gate)) return invalid("That isn't a plan check.");
  const fields = fieldsOf(input);
  if (fields.mode !== "report_only" && fields.mode !== "enforce") return invalid("Choose report only or enforced.");
  const reason = reasonOf(fields.reason);
  // Turning a check on changes what every customer can do: it needs a fuller reason.
  if (!reason || (fields.mode === "enforce" && reason.length < ENFORCE_REASON_MIN)) {
    return invalid(`Say why you're making this change (${fields.mode === "enforce" ? ENFORCE_REASON_MIN : 3}–500 characters).`);
  }
  const result = await ask(`/enforcement/${encodeURIComponent(gate)}`, { method: "PUT", body: { mode: fields.mode, reason } }, catalogFrom);
  if (result.ok) refresh();
  // A 404 without a code: this backend has no switch route yet, so nothing was changed.
  else if (result.status === 404 && !result.code) return invalid("This server can't switch plan checks yet. Nothing was changed.");
  return result;
}

/** The grace period after a failed payment (subscriptions phase 3b, D7). Null data means this
    server has no billing yet; the page then leaves the panel out. */
export async function getGraceDaysAction(): Promise<CatalogResult<number | null>> {
  const refusal = await staffRefusal();
  if (refusal) return refusal;
  const result = await ask("/billing/grace-days", { method: "GET" }, (data) => parseGraceDays(data));
  // A 404 without a code: this backend has no billing routes yet.
  if (!result.ok && result.status === 404 && !result.code) return { ok: true, data: null };
  return result;
}

/** Changes the grace period: applies to every organization whose payment fails from now on and to
    those already in their grace period. Needs a reason of at least 10 characters. */
export async function setGraceDaysAction(input: unknown): Promise<CatalogResult<number>> {
  const refusal = await staffRefusal();
  if (refusal) return refusal;
  const fields = fieldsOf(input);
  const graceDays = intIn(fields.graceDays, 0, GRACE_DAYS_MAX);
  if (graceDays === null) return invalid(`The grace period is a whole number of days from 0 to ${GRACE_DAYS_MAX}.`);
  const reason = reasonOf(fields.reason);
  if (!reason || reason.length < GRACE_REASON_MIN) return invalid(`Give a reason of ${GRACE_REASON_MIN} to 500 characters.`);
  const result = await ask("/billing/grace-days", { method: "PUT", body: { graceDays, reason } }, (data) => parseGraceDays(data));
  if (result.ok) refresh();
  // A 404 without a code: this backend has no billing routes, so nothing was changed.
  else if (result.status === 404 && !result.code) return invalid("This server can't change the grace period yet. Nothing was changed.");
  return result;
}
