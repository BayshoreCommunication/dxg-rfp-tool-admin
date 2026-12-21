import { costDaysOf, costLabel, costWithUnpriced, featureName, parsePlatformAiCost, tokensLabel } from "@/lib/aiCost/platformCost";

const totals = (costMicros: number, extra: Record<string, number> = {}) => ({ attempts: 3, succeeded: 2, inputTokens: 1000, outputTokens: 100, costMicros, unpricedTokens: 0, ...extra });
const raw = (overrides: Record<string, unknown> = {}) => ({
  asOf: "2026-12-14T12:00:00.000Z",
  days: 7,
  from: "2026-12-08T00:00:00.000Z",
  to: "2026-12-14T12:00:00.000Z",
  organizations: { checked: 12, truncated: false, failed: 0 },
  total: totals(6_500_000, { unpricedTokens: 15 }),
  byDay: [{ day: "2026-12-14", ...totals(2_000_000) }, { day: "2026-12-12", ...totals(4_500_000) }, { day: "2026-02-31", ...totals(1) }],
  byModel: [{ model: "gpt-4.1-mini", ...totals(6_500_000) }, { model: "bad model!", ...totals(0) }],
  byFeature: [{ feature: "proposal_draft", ...totals(6_500_000) }, { feature: "proposal_context", ...totals(0, { succeeded: 9 }) }],
  unpricedModels: ["mystery", 42],
  ...overrides,
});

describe("platform AI cost", () => {
  it("reads the answer, days oldest first, dropping and counting rows it can't read", () => {
    const cost = parsePlatformAiCost(raw(), 7);
    expect(cost?.byDay.map((row) => row.day)).toEqual(["2026-12-12", "2026-12-14"]);
    expect(cost?.byModel.map((row) => row.model)).toEqual(["gpt-4.1-mini"]);
    expect(cost?.byFeature.map((row) => row.feature)).toEqual(["proposal_draft"]);
    expect(cost?.unpricedModels).toEqual(["mystery"]);
    expect(cost?.omitted).toBe(4);
    expect(cost?.total.unpricedTokens).toBe(15);
  });

  it("refuses an answer that isn't one, or is for other days", () => {
    expect(parsePlatformAiCost(raw(), 30)).toBeNull();
    expect(parsePlatformAiCost(null, 7)).toBeNull();
    expect(parsePlatformAiCost(raw({ organizations: { checked: 1, truncated: "no", failed: 0 } }), 7)).toBeNull();
    expect(parsePlatformAiCost(raw({ total: totals(-1) }), 7)).toBeNull();
    expect(parsePlatformAiCost(raw({ asOf: "2026" }), 7)).toBeNull();
    expect(parsePlatformAiCost(raw({ byDay: "x" }), 7)).toBeNull();
    expect(parsePlatformAiCost(raw({ total: totals(1, { succeeded: 4 }) }), 7)).toBeNull();
    expect(parsePlatformAiCost(raw({ from: "2026-12-15T00:00:00.000Z" }), 7)).toBeNull();
  });

  it("drops a second row for the same day, model or feature, and counts it", () => {
    const cost = parsePlatformAiCost(raw({ byDay: [{ day: "2026-12-14", ...totals(1) }, { day: "2026-12-14", ...totals(2) }], byModel: [], byFeature: [], unpricedModels: [] }), 7);
    expect(cost?.byDay.map((row) => row.costMicros)).toEqual([1]);
    expect(cost?.omitted).toBe(1);
  });

  it("reads the days from the address, and words the figures", () => {
    expect([costDaysOf("7"), costDaysOf("90"), costDaysOf("14"), costDaysOf(undefined), costDaysOf("30; drop"), costDaysOf(["7"])]).toEqual([7, 90, 30, 30, 30, 30]);
    expect(costLabel(0)).toBe("$0");
    expect(costLabel(12)).toBe("under $0.0001");
    expect(costWithUnpriced(totals(1_200_000, { unpricedTokens: 5 }))).toBe("$1.20 at least");
    expect(costWithUnpriced(totals(1_200_000))).toBe("$1.20");
    expect(costLabel(4_200)).toBe("$0.0042");
    expect(costLabel(12_400_000)).toBe("$12.40");
    expect(costLabel(1_240_000_000)).toBe("$1,240");
    expect([tokensLabel(980), tokensLabel(34_500), tokensLabel(1_200_000)]).toEqual(["980", "34.5K", "1.2M"]);
    expect([featureName("proposal_draft"), featureName("new_thing")]).toEqual(["Proposal drafting", "new_thing"]);
  });
});
