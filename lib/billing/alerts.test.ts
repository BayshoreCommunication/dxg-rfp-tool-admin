import { dollarsLabel, parseBillingAlerts, planLabel, spikeRatioLabel } from "@/lib/billing/alerts";

const ORG = "6a0000000000000000000001";
const raw = (overrides: Record<string, unknown> = {}) => ({
  asOf: "2026-12-14T12:00:00.000Z",
  thresholds: { spikeMultiple: 5, spikeMinCredits: 100, baselineDays: 30, webhookStuckMinutes: 15, freeCostLimitMicros: 10_000_000 },
  organizations: { checked: 12, truncated: false, failed: 1 },
  costNotCompared: 2,
  reconciliations: { limit: 200, truncated: false },
  alerts: [
    { kind: "usage_spike", organizationId: ORG, name: "Acme", day: "2026-12-14", credits: 450, baselineCredits: 1200, dailyAverage: 40 },
    { kind: "ai_cost_over_revenue", organizationId: ORG, name: "Acme", month: "2026-12", costMicros: 49_010_000, costComplete: false, revenueMonthlyCents: 4900, interval: "year" },
    { kind: "ai_cost_over_revenue", organizationId: ORG, name: "Acme", month: "2026-12", costMicros: 11_000_000, costComplete: true, revenueMonthlyCents: null, interval: null },
    { kind: "webhook_stuck", organizationId: ORG, name: "Acme", count: 2, oldestReceivedAt: "2026-12-14T09:00:00.000Z" },
    { kind: "reconciliation_change", organizationId: ORG, name: null, at: "2026-12-10T03:00:00.000Z", fromPlan: "starter", toPlan: "free_trial", fromPlanName: "Starter", toPlanName: null },
    // Unreadable values are dropped, never shown as "none" or "not checked".
    { kind: "reconciliation_change", organizationId: ORG, name: null, at: "2026-12-10T03:00:00.000Z", fromPlan: "Old-Plan", toPlan: null, fromPlanName: null, toPlanName: null },
    { kind: "reconciliation_change", organizationId: ORG, name: "", at: "2026-12-10T03:00:00.000Z", fromPlan: null, toPlan: null, fromPlanName: null, toPlanName: null },
    { kind: "reconciliation_change", organizationId: ORG, name: null, at: "Dec 10", fromPlan: null, toPlan: null, fromPlanName: null, toPlanName: null },
    { kind: "usage_spike", organizationId: ORG, name: "Acme", day: "2026-02-31", credits: 450, baselineCredits: 0, dailyAverage: 0 },
    { kind: "ai_cost_over_revenue", organizationId: ORG, name: "Acme", month: "2026-12", costMicros: 1, costComplete: "yes", revenueMonthlyCents: null, interval: null },
    { kind: "ai_cost_over_revenue", organizationId: ORG, name: "Acme", month: "2026-12", costMicros: 1, costComplete: true, revenueMonthlyCents: -5, interval: null },
    { kind: "usage_spike", organizationId: "nope", name: "Bad", day: "2026-12-14", credits: 1, dailyAverage: 0 },
    { kind: "something_new", organizationId: ORG, name: "Acme" },
    { kind: "webhook_stuck", organizationId: ORG, name: "Acme", count: 0, oldestReceivedAt: "2026-12-14T09:00:00.000Z" },
  ],
  ...overrides,
});

describe("billing alerts", () => {
  it("reads every kind, dropping rows it can't read and counting them", () => {
    const alerts = parseBillingAlerts(raw());
    expect(alerts?.alerts.map((alert) => alert.kind)).toEqual(["usage_spike", "ai_cost_over_revenue", "ai_cost_over_revenue", "webhook_stuck", "reconciliation_change"]);
    expect(alerts?.omitted).toBe(9);
    expect(alerts?.organizations).toEqual({ checked: 12, truncated: false, failed: 1 });
    expect(alerts?.alerts[4]).toMatchObject({ name: null, fromPlan: "starter", toPlan: "free_trial", fromPlanName: "Starter", toPlanName: null });
    expect(alerts?.reconciliations).toEqual({ limit: 200, truncated: false });
  });

  it("refuses an answer that isn't one", () => {
    expect(parseBillingAlerts(null)).toBeNull();
    expect(parseBillingAlerts(raw({ alerts: "x" }))).toBeNull();
    expect(parseBillingAlerts(raw({ thresholds: null }))).toBeNull();
    expect(parseBillingAlerts(raw({ asOf: "never" }))).toBeNull();
    expect(parseBillingAlerts(raw({ organizations: { checked: -1, truncated: false, failed: 0 } }))).toBeNull();
    // A "there were more" flag that can't be read refuses the answer rather than hide it.
    expect(parseBillingAlerts(raw({ organizations: { checked: 1, truncated: "yes", failed: 0 } }))).toBeNull();
    expect(parseBillingAlerts(raw({ reconciliations: { limit: 200 } }))).toBeNull();
    expect(parseBillingAlerts(raw({ asOf: "2026" }))).toBeNull();
  });

  it("words the figures", () => {
    expect(dollarsLabel(49_010_000)).toBe("$49.01");
    expect(dollarsLabel(1_240_000_000)).toBe("$1,240");
    // Close figures under $1,000 keep their cents.
    expect(dollarsLabel(149_600_000)).toBe("$149.60");
    expect(spikeRatioLabel(450, 1200, 30)).toBe("11.3× the daily average of 40 credits");
    expect(spikeRatioLabel(120, 1, 30)).toBe("against 1 credit in all");
    expect(spikeRatioLabel(120, 0, 30)).toBe("with no AI use before");
    expect(planLabel("starter", "Starter")).toBe("the Starter plan");
    expect(planLabel("old_plan", null)).toBe("the old_plan plan");
    expect(planLabel(null, null)).toBe("no plan");
  });
});
