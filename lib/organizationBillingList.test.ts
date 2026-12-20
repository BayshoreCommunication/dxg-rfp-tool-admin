import { billingRowOf, billingStatusLabel, listFiltersOf, meterPercent } from "./organizationPlans";

// Subscriptions phase 5b: the organizations list's billing column, usage bars and filters.

const row = {
  status: "past_due",
  renewsAt: "2027-01-01T00:00:00.000Z",
  cancelsAtPeriodEnd: false,
  graceEndsAt: "2026-12-27T00:00:00.000Z",
  period: "2026-12",
  usage: { proposals: { used: 4, limit: 10 }, aiCredits: { used: 450, limit: 500 }, seats: { used: 2, limit: null } },
};

describe("organization list billing", () => {
  it("reads a billing row and refuses one that isn't", () => {
    expect(billingRowOf(row)).toEqual(row);
    expect(billingRowOf({ ...row, usage: { ...row.usage, aiCredits: null } })?.usage.aiCredits).toBeNull();
    expect(billingRowOf(null)).toBeNull();
    expect(billingRowOf({ ...row, status: "weird" })).toBeNull();
    expect(billingRowOf({ ...row, usage: { ...row.usage, proposals: { used: -1, limit: 3 } } })).toBeNull();
    expect(billingRowOf({ ...row, renewsAt: "soon", period: "December" })).toMatchObject({ renewsAt: null, period: null });
  });

  it("labels the status", () => {
    const parsed = billingRowOf(row)!;
    expect(billingStatusLabel(parsed)).toBe("Payment failed");
    expect(billingStatusLabel({ ...parsed, status: "active" })).toBe("Subscribed");
    expect(billingStatusLabel({ ...parsed, status: "active", cancelsAtPeriodEnd: true })).toBe("Canceling");
    expect(billingStatusLabel({ ...parsed, status: "canceled" })).toBe("Canceled");
    expect(billingStatusLabel({ ...parsed, status: "none" })).toBe("No subscription");
  });

  it("measures a limit; no limit and a limit of 0 have no bar", () => {
    expect(meterPercent({ used: 4, limit: 10 })).toBe(40);
    expect(meterPercent({ used: 12, limit: 10 })).toBe(100);
    expect(meterPercent({ used: 3, limit: null })).toBeNull();
    expect(meterPercent({ used: 0, limit: 0 })).toBeNull();
  });

  it("keeps only known filters from the address", () => {
    expect(listFiltersOf({ plan: "starter", billing: "past_due", usage: "near" })).toEqual({ plan: "starter", billing: "past_due", usage: "near" });
    expect(listFiltersOf({ plan: "Robert'); DROP", billing: "$where", usage: ["over"] })).toEqual({ plan: null, billing: null, usage: null });
    expect(listFiltersOf({})).toEqual({ plan: null, billing: null, usage: null });
  });
});
