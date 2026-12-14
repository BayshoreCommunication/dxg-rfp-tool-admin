import { graceMissing, parseGraceDays, switchMissing, dateLabel, draftBody, localToIso, formFrom, limitLabel, parseCatalog, parsePreview, refusalText, type PlanCatalog } from "./planCatalog";

const registry: PlanCatalog["registry"] = {
  limits: [{ key: "proposals", enforced: true, mode: "report_only" }, { key: "seats", enforced: false, mode: "report_only" }],
  features: [{ key: "vendorResponses", enforced: true, mode: "always" }, { key: "support", enforced: false, mode: "report_only" }],
};
const version = {
  version: 1, status: "published", allowancePeriod: "lifetime", limits: { proposals: 2, seats: null },
  features: { vendorResponses: false, support: true }, priceMonthlyCents: 9900, priceYearlyCents: null, currency: "usd", note: null,
  publishedAt: "2026-12-13T00:00:00.000Z",
};
const catalog = {
  registry,
  plans: [{ key: "free_trial", name: "Free trial", visibility: "public", sortOrder: 0, retiredAt: null, versions: [version] }],
  creditRules: [], modelPrices: [],
};

describe("plan catalog helpers", () => {
  it("checks a grace period change: whole days 0 to 60, a real change, a reason of 10 or more", () => {
    expect(graceMissing({ days: "14", reason: "Board decided this", current: 7 })).toBeNull();
    expect(graceMissing({ days: "0", reason: "Board decided this", current: 7 })).toBeNull();
    for (const days of ["61", "-1", "2.5", "", "7d", "100"]) {
      expect(graceMissing({ days, reason: "Board decided this", current: 7 })).toMatch(/0 to 60/);
    }
    expect(graceMissing({ days: "7", reason: "Board decided this", current: 7 })).toMatch(/already 7 days/);
    expect(graceMissing({ days: "1", reason: "Board decided this", current: 1 })).toMatch(/already 1 day\./);
    expect(graceMissing({ days: "14", reason: "short", current: 7 })).toMatch(/10 to 500/);
    expect(parseGraceDays({ graceDays: 7 })).toBe(7);
    for (const value of [{ graceDays: 61 }, { graceDays: "7" }, null, 7]) expect(parseGraceDays(value)).toBeNull();
  });

  it("reads each check's mode and the switches; an older answer without them still parses", () => {
    const parsed = parseCatalog({ ...catalog, enforcement: [{ gate: "seats", mode: "enforce", updatedAt: "2026-12-14T00:00:00.000Z" }, { gate: "nope", mode: "enforce" }, { gate: "teams", mode: "off" }] });
    expect(parsed?.enforcement).toEqual([{ gate: "seats", mode: "enforce", updatedAt: "2026-12-14T00:00:00.000Z" }]);
    const older = parseCatalog({ ...catalog, registry: { limits: [{ key: "proposals", enforced: true }], features: [{ key: "support", enforced: false }] } });
    expect(older?.registry.limits[0].mode).toBe("always");
    expect(older?.registry.features[0].mode).toBe("report_only");
    expect(older?.enforcement).toEqual([]);
  });

  it("turning a check on needs a 10-character reason and the name typed exactly; report only needs a reason", () => {
    const name = "Seats";
    expect(switchMissing({ target: "enforce", reason: "D2 decided by DXG", typed: "Seats", name })).toBeNull();
    expect(switchMissing({ target: "enforce", reason: "ok", typed: "Seats", name })).toMatch(/10 to 500/);
    expect(switchMissing({ target: "enforce", reason: "D2 decided by DXG", typed: "seats", name })).toMatch(/Type Seats/);
    expect(switchMissing({ target: "enforce", reason: "D2 decided by DXG", typed: "", name })).toMatch(/Type Seats/);
    expect(switchMissing({ target: "report_only", reason: "too", typed: "", name })).toBeNull();
    expect(switchMissing({ target: "report_only", reason: "  ", typed: "", name })).toMatch(/3 to 500/);
    expect(switchMissing({ target: "enforce", reason: "x".repeat(501), typed: "Seats", name })).toMatch(/10 to 500/);
  });

  it("parses the catalog and refuses an answer that isn't one", () => {
    expect(parseCatalog(catalog)?.plans[0].versions[0].limits).toEqual({ proposals: 2, seats: null });
    expect(parseCatalog({ ...catalog, plans: [{ ...catalog.plans[0], visibility: "secret" }] })).toBeNull();
    expect(parseCatalog({ ...catalog, plans: [{ ...catalog.plans[0], versions: [{ ...version, limits: { proposals: -1 } }] }] })).toBeNull();
    expect(parseCatalog(null)).toBeNull();
  });

  it("fills a form from a version and turns it back into a complete body", () => {
    const form = formFrom(registry, parseCatalog(catalog)!.plans[0].versions[0]);
    expect(form.limits).toEqual({ proposals: { unlimited: false, value: "2" }, seats: { unlimited: true, value: "0" } });
    expect(form.priceMonthly).toBe("99.00");
    const body = draftBody(registry, { ...form, reason: "Raise the trial", limits: { ...form.limits, proposals: { unlimited: false, value: "3" } } });
    expect(body).toEqual({ ok: true, body: {
      allowancePeriod: "lifetime", limits: { proposals: 3, seats: null }, features: { vendorResponses: false, support: true },
      priceMonthlyCents: 9900, priceYearlyCents: null, currency: "usd", note: null, reason: "Raise the trial",
    } });
  });

  it("says what to fix before anything is sent", () => {
    const form = { ...formFrom(registry, null), reason: "ok then" };
    expect(draftBody(registry, { ...form, limits: { ...form.limits, proposals: { unlimited: false, value: "2.5" } } })).toEqual({ ok: false, error: expect.stringMatching(/Proposals/) });
    expect(draftBody(registry, { ...form, priceMonthly: "9.999" })).toEqual({ ok: false, error: expect.stringMatching(/monthly price/) });
    expect(draftBody(registry, { ...form, reason: " " })).toEqual({ ok: false, error: expect.stringMatching(/why/) });
  });

  it("labels limits with counts and never shows backend text", () => {
    expect(limitLabel("proposals", 1)).toBe("1 proposal");
    expect(limitLabel("seats", null)).toBe("Unlimited");
    expect(refusalText(409, "DRAFT_CHANGED", true)).toMatch(/Review it again/);
    expect(refusalText(500, "SOMETHING_NEW", true)).toMatch(/may or may not have been saved/);
    expect(refusalText(500, null, false)).toMatch(/couldn't be loaded/);
  });

  it("parses a preview", () => {
    const preview = parsePreview({
      plan: "free_trial", draftVersion: 2, currentVersion: 1, allowancePeriod: "lifetime",
      diff: { limits: [{ key: "proposals", from: 2, to: 1, lowered: true }], featuresRemoved: ["support"], featuresAdded: [] },
      organizations: { total: 3, byVersion: [{ version: null, organizations: 3 }] },
      overLowered: [{ key: "proposals", limit: 1, organizationsOver: 2 }], publishable: true,
    });
    expect(preview?.overLowered).toEqual([{ key: "proposals", limit: 1, organizationsOver: 2 }]);
    expect(parsePreview({ plan: "x" })).toBeNull();
  });

  it("converts a local start time to UTC in the browser, and shows dates in UTC", () => {
    expect(localToIso("")).toBe("");
    expect(localToIso("not a date")).toBeNull();
    expect(localToIso("2026-12-14T09:00")).toBe(new Date("2026-12-14T09:00").toISOString());
    expect(dateLabel("2026-12-14T14:00:00.000Z")).toBe("Dec 14, 2026, 2:00 PM UTC");
  });
});
