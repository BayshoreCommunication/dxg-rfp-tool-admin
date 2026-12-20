import { centsLabel, costLabel, featureLabel, invoiceStatusLabel, marginOf, parseOrganizationBilling, shortMonth } from "@/lib/organizationBilling/detail";

const ORG = "6a0000000000000000000001";
const totals = (credits: number, costMicros: number | null) => ({ runs: 2, credits, inputTokens: 100, outputTokens: 50, costMicros });
const meter = (used: number, limit: number | null) => ({ used, limit, enforced: true });
const raw = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG,
  plan: { key: "pro", name: "Pro", version: 2, allowancePeriod: "monthly" },
  exempt: false,
  billing: {
    status: "active", subscriptionStatus: "active", renewsAt: "2027-06-01T00:00:00.000Z", cancelsAtPeriodEnd: false, graceEndsAt: null, period: "2026-12",
    usage: { proposals: meter(4, 10), aiCredits: meter(450, 500), seats: meter(2, 5), teams: meter(0, 2) },
  },
  interval: "year",
  revenue: { monthlyCents: 8250, currency: "usd" },
  margin: { month: "2026-12", aiCostMicros: 2_500_000, credits: 450 },
  usage: {
    from: "2026-07-01T00:00:00.000Z", to: "2026-12-15T00:00:00.000Z",
    byMonth: [{ month: "2026-12", ...totals(450, 2_500_000) }, { month: "2026-13", ...totals(1, 1) }],
    byFeature: [{ feature: "proposal_intelligence", ...totals(450, 2_500_000) }],
    byMember: [{ actorUserMongoId: "6a0000000000000000000002", name: "Dana", ...totals(450, null) }, { actorUserMongoId: null, name: null, ...totals(1, 0) }],
    total: totals(450, 2_500_000), unpricedModels: ["mystery-model"], unratedRuns: 1,
  },
  stripe: { dashboardUrl: "https://dashboard.stripe.com/test/customers/cus_Abc123" },
  invoices: { available: true, items: [
    { id: "in_1", number: "A-1", status: "paid", totalCents: 99000, amountPaidCents: 99000, currency: "usd", created: "2026-06-01T00:00:00.000Z", dashboardUrl: "https://dashboard.stripe.com/test/invoices/in_1" },
    { id: "in_2", number: null, status: "open", totalCents: 99000, amountPaidCents: 0, currency: "usd", created: "2026-07-01T00:00:00.000Z", dashboardUrl: "https://evil.example/invoices/in_2" },
  ] },
  ...overrides,
});

describe("the Usage and billing tab's data", () => {
  it("reads a full answer, dropping bad rows", () => {
    const detail = parseOrganizationBilling(raw(), ORG);
    expect(detail).not.toBeNull();
    expect(detail?.plan).toEqual({ key: "pro", name: "Pro", version: 2, allowancePeriod: "monthly" });
    expect(detail?.usage.byMonth.map((row) => row.month)).toEqual(["2026-12"]);
    expect(detail?.usage.byMember).toHaveLength(2);
    expect(detail?.usage.byMember[0].costMicros).toBeNull();
    expect(detail?.invoices).toEqual({ available: true, items: [expect.objectContaining({ id: "in_1" })], omitted: 1 });
    expect(detail?.stripe?.dashboardUrl).toBe("https://dashboard.stripe.com/test/customers/cus_Abc123");
  });

  it("refuses an answer for another organization or without its core", () => {
    expect(parseOrganizationBilling(raw(), "6a0000000000000000000009")).toBeNull();
    expect(parseOrganizationBilling(raw({ margin: null }), ORG)).toBeNull();
    expect(parseOrganizationBilling(raw({ billing: {} }), ORG)).toBeNull();
    expect(parseOrganizationBilling(null, ORG)).toBeNull();
  });

  it("keeps Stripe links only to Stripe's dashboard, and reads the invoice states", () => {
    expect(parseOrganizationBilling(raw({ stripe: { dashboardUrl: "https://dashboard.stripe.com.evil.example/customers/cus_1" } }), ORG)?.stripe).toBeNull();
    expect(parseOrganizationBilling(raw({ stripe: { dashboardUrl: "javascript:alert(1)" } }), ORG)?.stripe).toBeNull();
    expect(parseOrganizationBilling(raw({ invoices: { available: false } }), ORG)?.invoices).toEqual({ available: false });
    expect(parseOrganizationBilling(raw({ invoices: null, stripe: null }), ORG)?.invoices).toBeNull();
  });

  it("keeps an invoice whose total is negative after a credit", () => {
    const credit = { id: "in_3", number: "A-3", status: "paid", totalCents: -500, amountPaidCents: 0, currency: "usd", created: "2026-08-01T00:00:00.000Z", dashboardUrl: "https://dashboard.stripe.com/invoices/in_3" };
    expect(parseOrganizationBilling(raw({ invoices: { available: true, items: [credit] } }), ORG)?.invoices).toEqual({ available: true, items: [credit], omitted: 0 });
  });

  it("works out the margin only in US dollars with a known cost", () => {
    const detail = parseOrganizationBilling(raw(), ORG)!;
    expect(marginOf(detail)).toEqual({ revenueCents: 8250, costCents: 250, marginCents: 8000, share: 97 });
    expect(marginOf({ ...detail, margin: { ...detail.margin, aiCostMicros: 100_000_000 } })).toMatchObject({ marginCents: -1750 });
    expect(marginOf({ ...detail, margin: { ...detail.margin, aiCostMicros: null } })).toBeNull();
    expect(marginOf({ ...detail, revenue: { monthlyCents: 8250, currency: "eur" } })).toBeNull();
    expect(marginOf({ ...detail, revenue: null })).toBeNull();
  });

  it("words money, cost, months, features and invoice states", () => {
    expect(centsLabel(8250, "usd")).toBe("$82.50");
    expect(centsLabel(125000, "usd")).toBe("$1,250");
    expect(centsLabel(0, "usd")).toBe("$0");
    expect(costLabel(null)).toBe("unknown");
    expect(costLabel(10)).toBe("under $0.0001");
    expect(costLabel(100)).toBe("$0.0001");
    expect(centsLabel(-500, "usd")).toBe("-$5");
    expect(costLabel(0)).toBe("$0");
    expect(costLabel(2_500_000)).toBe("$2.50");
    expect(costLabel(4_000)).toBe("$0.004");
    expect(shortMonth("2026-12")).toBe("Dec 2026");
    expect(featureLabel("proposal_intelligence")).toBe("Proposal intelligence");
    expect(invoiceStatusLabel("uncollectible")).toBe("Uncollectible");
    expect(invoiceStatusLabel("paid")).toBe("Paid");
  });
});
