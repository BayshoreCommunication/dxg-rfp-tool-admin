import { busiestMonth, loadMemberUsagePage, memberUsagePath, parseMemberUsage } from "@/lib/organizationManagement/memberUsage";

const ORG = "6a0000000000000000000001";
const USER = "6a0000000000000000000002";
const totals = (credits: number, costMicros: number | null = 1000) => ({ runs: 1, credits, inputTokens: 10, outputTokens: 5, costMicros });
const raw = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG,
  member: { userId: USER, name: "Dana", status: "active", email: "dana@example.com" },
  months: [
    { month: "2026-11", ...totals(10), proposalsCreated: 2 },
    { month: "2026-12", ...totals(30, null), proposalsCreated: 0 },
    { month: "2026-13", ...totals(1), proposalsCreated: 0 },
  ],
  byFeature: [{ feature: "extraction", ...totals(40) }, { feature: "", ...totals(1) }],
  total: { ...totals(40), proposalsCreated: 2 },
  unpricedModels: ["mystery"],
  unratedRuns: 1,
  ...overrides,
});

describe("a member's usage over time", () => {
  it("reads the answer, dropping bad rows and anything not asked for", () => {
    const usage = parseMemberUsage(raw(), ORG, USER);
    expect(usage?.member).toEqual({ userId: USER, name: "Dana", status: "active" });
    expect(usage?.months.map((row) => row.month)).toEqual(["2026-11", "2026-12"]);
    expect(usage?.months[1].costMicros).toBeNull();
    expect(usage?.byFeature).toHaveLength(1);
    expect(JSON.stringify(usage)).not.toMatch(/@/);
    expect(usage?.omitted).toBe(2);
  });

  it("puts months oldest first, once each", () => {
    const months = [
      { month: "2026-12", ...totals(3), proposalsCreated: 0 },
      { month: "2026-10", ...totals(1), proposalsCreated: 0 },
      { month: "2026-12", ...totals(9), proposalsCreated: 0 },
    ];
    expect(parseMemberUsage(raw({ months }), ORG, USER)?.months.map((row) => [row.month, row.credits])).toEqual([["2026-10", 1], ["2026-12", 3]]);
  });

  it("refuses an answer for another organization or member, or without months", () => {
    expect(parseMemberUsage(raw(), "6a0000000000000000000009", USER)).toBeNull();
    expect(parseMemberUsage(raw(), ORG, "6a0000000000000000000009")).toBeNull();
    expect(parseMemberUsage(raw({ months: [] }), ORG, USER)).toBeNull();
    expect(parseMemberUsage(null, ORG, USER)).toBeNull();
  });

  it("finds the busiest month, and none without AI use", () => {
    const usage = parseMemberUsage(raw(), ORG, USER)!;
    expect(busiestMonth(usage.months)?.month).toBe("2026-12");
    expect(busiestMonth(usage.months.map((row) => ({ ...row, credits: 0 })))).toBeNull();
  });

  it("asks nothing for an address that isn't made of ids, and has its own path", async () => {
    const usage = jest.fn();
    expect(await loadMemberUsagePage({ usage }, "nope", USER)).toEqual({ ok: false, failure: "invalid_id", code: null });
    expect(usage).not.toHaveBeenCalled();
    expect(memberUsagePath(ORG, USER)).toBe(`/organization-management/${ORG}/members/${USER}/usage`);
  });
});
