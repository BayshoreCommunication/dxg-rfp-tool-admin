import { daysLeftLabel, dayLabel, monthLabel, moneyLabel, parseBillingOverview } from "./overview";

const valid = () => ({
  asOf: "2026-12-14T12:00:00.000Z",
  month: "2026-12",
  organizations: { total: 8, exempt: 1, byPlan: [{ key: "starter", name: "Starter", organizations: 3, subscribed: 2 }] },
  revenue: { byCurrency: [{ currency: "usd", mrrCents: 18900, arrCents: 226800, subscriptions: 3 }], subscriptions: { month: 2, year: 1 }, unpriced: 1 },
  thisMonth: { newSubscriptions: 2, upgrades: 1, downgrades: 1, cancellations: 1, fellBackAfterGrace: 1, staffChanges: 1, truncated: false },
  payments: {
    graceDays: 7,
    inGrace: [{ organizationId: "64b7f0c2a1b2c3d4e5f60001", name: "Early Inc", planName: "Starter", pastDueSince: "2026-12-09T12:00:00.000Z", graceEndsAt: "2026-12-16T12:00:00.000Z" }],
    inGraceTotal: 1,
    pastGrace: 1,
  },
});

describe("billing overview parser", () => {
  it("reads a valid answer", () => {
    expect(parseBillingOverview(valid())).toEqual(valid());
  });

  it("refuses an answer that isn't one", () => {
    expect(parseBillingOverview(null)).toBeNull();
    expect(parseBillingOverview({ ...valid(), month: "2026-13" })).toBeNull();
    expect(parseBillingOverview({ ...valid(), organizations: { ...valid().organizations, total: -1 } })).toBeNull();
    expect(parseBillingOverview({ ...valid(), thisMonth: { ...valid().thisMonth, upgrades: "1" } })).toBeNull();
  });

  it("drops bad rows: an id that isn't one, more paying than organizations, a bad currency", () => {
    const data = valid();
    data.payments.inGrace.push({ ...data.payments.inGrace[0], organizationId: "../x" });
    data.organizations.byPlan.push({ key: "pro", name: "Pro", organizations: 1, subscribed: 2 });
    data.revenue.byCurrency.push({ currency: "US$", mrrCents: 1, arrCents: 12, subscriptions: 1 });
    const parsed = parseBillingOverview(data);
    expect(parsed?.payments.inGrace).toHaveLength(1);
    expect(parsed?.organizations.byPlan).toHaveLength(1);
    expect(parsed?.revenue.byCurrency).toHaveLength(1);
    expect(parsed?.payments.inGraceTotal).toBe(1);
  });
});

describe("billing overview words", () => {
  it("formats months, days, money and days left", () => {
    expect(monthLabel("2026-12")).toBe("December 2026");
    expect(dayLabel("2026-12-16T23:30:00.000Z")).toBe("16 Dec 2026");
    expect(moneyLabel(18900, "usd")).toBe("$189");
    expect(moneyLabel(4950, "usd")).toBe("$49.50");
    expect(moneyLabel(0, "usd")).toBe("$0");
    expect(moneyLabel(1234500, "eur")).toBe("€12,345");
    const now = new Date("2026-12-14T12:00:00.000Z");
    expect(daysLeftLabel("2026-12-16T12:00:00.000Z", now)).toBe("2 days left");
    expect(daysLeftLabel("2026-12-15T00:00:00.000Z", now)).toBe("1 day left");
    expect(daysLeftLabel("2026-12-14T00:00:00.000Z", now)).toBe("ends today");
    expect(daysLeftLabel("2026-12-14T23:00:00.000Z", new Date("2026-12-14T01:00:00.000Z"))).toBe("ends today");
    expect(daysLeftLabel("2026-12-15T00:30:00.000Z", new Date("2026-12-14T23:30:00.000Z"))).toBe("1 day left");
  });
});
