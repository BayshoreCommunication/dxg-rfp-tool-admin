import { readFileSync } from "node:fs";
import { join } from "node:path";

jest.mock("server-only", () => ({}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/server/backendClient", () => ({ authenticatedBackendFetch: jest.fn() }));
jest.mock("@/lib/server/staffAdmin", () => ({ checkStaffAdmin: jest.fn() }));

import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import { checkStaffAdmin } from "@/lib/server/staffAdmin";
import {
  addCreditRuleAction,
  addModelPriceAction,
  createPlanAction,
  discardDraftAction,
  moveOrganizationsAction,
  updatePlanAction,
  getPlanCatalogAction,
  publishDraftAction,
  saveDraftAction,
  setEnforcementAction,
  getGraceDaysAction,
  setGraceDaysAction,
} from "./planCatalog";

const mockedFetch = jest.mocked(authenticatedBackendFetch);
const mockedStaff = jest.mocked(checkStaffAdmin);
const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;
const catalog = { registry: { limits: [], features: [] }, plans: [], creditRules: [], modelPrices: [] };

describe("plan catalog actions", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    mockedStaff.mockReset();
    mockedStaff.mockResolvedValue("staff");
  });

  it("asks nothing for a session that isn't staff", async () => {
    mockedStaff.mockResolvedValue("not_staff");
    await expect(getPlanCatalogAction()).resolves.toMatchObject({ ok: false });
    await expect(publishDraftAction("free_trial", { version: 2, mode: "now", reason: "go live" })).resolves.toMatchObject({ ok: false });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("refuses a malformed plan key before asking", async () => {
    await expect(saveDraftAction("../organizations", { reason: "x" })).resolves.toEqual({ ok: false, error: "That isn't a plan key." });
    await expect(createPlanAction({ key: "Bad Key", name: "x", reason: "new" })).resolves.toMatchObject({ ok: false });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("rebuilds the body from checked fields only", async () => {
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { version: 2, catalog } }));
    await saveDraftAction("free_trial", {
      allowancePeriod: "lifetime", limits: { proposals: 3, seats: null, "$where": 1, evil: "x" }, features: { support: true, junk: "yes" },
      priceMonthlyCents: 9900, reason: " Raise it ", extra: "dropped", organizationId: "a".repeat(24),
    });
    const [url, init] = mockedFetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/admin\/plan-catalog\/plans\/free_trial\/draft$/);
    expect(init).toMatchObject({ method: "PUT", cache: "no-store" });
    expect(JSON.parse(String(init?.body))).toEqual({
      allowancePeriod: "lifetime", limits: { proposals: 3, seats: null }, features: { support: true },
      priceMonthlyCents: 9900, priceYearlyCents: null, currency: "usd", note: null, reason: "Raise it",
    });
  });

  it("publishes the reviewed version with an explicit mode, defaulting to at renewal", async () => {
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { published: { version: 2 }, held: 4, moved: 0, catalog } }));
    await expect(publishDraftAction("free_trial", { version: 2, mode: "whenever", reason: "Lower it" })).resolves.toEqual({ ok: true, data: { version: 2, held: 4, moved: 0 } });
    expect(JSON.parse(String(mockedFetch.mock.calls[0][1]?.body))).toEqual({ version: 2, mode: "at_renewal", reason: "Lower it" });
  });

  it("shows fixed wording for refusals, and an unconfirmed write as maybe saved", async () => {
    mockedFetch.mockResolvedValueOnce(json(409, { success: false, code: "DRAFT_CHANGED", message: "internal detail" }));
    const refused = await publishDraftAction("free_trial", { version: 2, mode: "now", reason: "go live" });
    expect(refused).toEqual({ ok: false, error: expect.stringMatching(/Review it again/), code: "DRAFT_CHANGED", status: 409 });
    expect(JSON.stringify(refused)).not.toMatch(/internal detail/);
    mockedFetch.mockRejectedValueOnce(new Error("socket hang up"));
    await expect(addCreditRuleAction({ feature: "proposal_draft", unit: "run", credits: 1, reason: "new rate" })).resolves.toEqual({
      ok: false, error: expect.stringMatching(/may or may not have been saved/),
    });
  });

  it("lives outside the organization pages and links without prefetch", () => {
    const screen = readFileSync(join(process.cwd(), "components/plans/PlanCatalogScreen.tsx"), "utf8");
    expect(screen).not.toMatch(/\/organizations\//);
    for (const match of screen.matchAll(/<Link[^>]*>/g)) expect(match[0]).toMatch(/prefetch=\{false\}/);
    const actions = readFileSync(join(process.cwd(), "app/actions/planCatalog.ts"), "utf8");
    const exported = [...actions.matchAll(/export async function (\w+)/g)].map((m) => m[1]);
    expect(exported.length).toBe(14);
    // Each exported body, up to the next export: the staff check comes before its one request.
    const bodies = actions.split(/export async function /).slice(1);
    for (const body of bodies) {
      const check = body.indexOf("staffRefusal()");
      expect(check).toBeGreaterThan(-1);
      const request = body.search(/\bask\(/);
      if (request !== -1) expect(check).toBeLessThan(request);
    }
  });

  it("refuses unchecked values before asking", async () => {
    await expect(updatePlanAction("free_trial", { name: "Free trial", visibility: "public", sortOrder: 0, reason: "rename" })).resolves.toMatchObject({ ok: false });
    await expect(updatePlanAction("free_trial", { name: "Free trial", sortOrder: Number.NaN, retired: false, reason: "rename" })).resolves.toMatchObject({ ok: false });
    await expect(discardDraftAction("free_trial", { reason: "no" })).resolves.toMatchObject({ ok: false });
    await expect(moveOrganizationsAction("free_trial", {})).resolves.toMatchObject({ ok: false });
    await expect(addCreditRuleAction({ feature: "anything_else", unit: "run", credits: 1, reason: "new rate" })).resolves.toMatchObject({ ok: false });
    await expect(addCreditRuleAction({ feature: "proposal_draft", unit: "run", credits: 1.0001, reason: "new rate" })).resolves.toMatchObject({ ok: false });
    await expect(addModelPriceAction({ model: "gpt 5; drop", inputMicrosPerMillion: 1, outputMicrosPerMillion: 1, reason: "new price" })).resolves.toMatchObject({ ok: false });
    // A local time with no zone would be read in the server's zone: only UTC ISO is accepted.
    await expect(addModelPriceAction({ model: "gpt-5", inputMicrosPerMillion: 1, outputMicrosPerMillion: 1, effectiveFrom: "2026-12-14T09:00", reason: "new price" })).resolves.toMatchObject({ ok: false });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("sends a retirement, a move and a dated price as checked bodies", async () => {
    mockedFetch.mockResolvedValueOnce(json(200, { success: true, data: catalog }));
    await expect(updatePlanAction("starter", { name: " Starter ", visibility: "hidden", sortOrder: 10, retired: true, reason: "replaced", extra: 1 })).resolves.toMatchObject({ ok: true });
    expect(mockedFetch.mock.calls[0][1]).toMatchObject({ method: "PATCH" });
    expect(JSON.parse(String(mockedFetch.mock.calls[0][1]?.body))).toEqual({ name: "Starter", visibility: "hidden", sortOrder: 10, retired: true, reason: "replaced" });

    mockedFetch.mockResolvedValueOnce(json(200, { success: true, data: { plan: "starter", version: 3, moved: 7 } }));
    await expect(moveOrganizationsAction("starter", { reason: "finish the move" })).resolves.toEqual({ ok: true, data: { version: 3, moved: 7 } });
    expect(String(mockedFetch.mock.calls[1][0])).toMatch(/\/plans\/starter\/move-organizations$/);

    mockedFetch.mockResolvedValueOnce(json(200, { success: true, data: { id: "x", catalog } }));
    await addModelPriceAction({ model: "gpt-5", inputMicrosPerMillion: 1250000, outputMicrosPerMillion: 10000000, effectiveFrom: "2026-12-14T14:00:00.000Z", reason: "new price" });
    expect(JSON.parse(String(mockedFetch.mock.calls[2][1]?.body))).toEqual({
      provider: "openai", model: "gpt-5", inputMicrosPerMillion: 1250000, outputMicrosPerMillion: 10000000, effectiveFrom: "2026-12-14T14:00:00.000Z", reason: "new price",
    });
  });

  it("reports a publish whose move failed with moved: null", async () => {
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { published: { version: 2 }, held: 0, moved: null, catalog } }));
    await expect(publishDraftAction("free_trial", { version: 2, mode: "now", reason: "go live" })).resolves.toEqual({ ok: true, data: { version: 2, held: 0, moved: null } });
  });

  it("switches a check with a checked mode and reason, and refuses anything else before asking", async () => {
    await expect(setEnforcementAction("vendorResponses", { mode: "enforce", reason: "D6 decided" })).resolves.toMatchObject({ ok: false });
    await expect(setEnforcementAction("../plans", { mode: "enforce", reason: "D6 decided" })).resolves.toMatchObject({ ok: false });
    await expect(setEnforcementAction("seats", { mode: "off", reason: "D6 decided" })).resolves.toMatchObject({ ok: false });
    await expect(setEnforcementAction("seats", { mode: "enforce", reason: "x" })).resolves.toMatchObject({ ok: false });
    await expect(setEnforcementAction("seats", { mode: "enforce", reason: "ok go" })).resolves.toMatchObject({ ok: false });
    mockedStaff.mockResolvedValue("not_staff");
    await expect(setEnforcementAction("seats", { mode: "enforce", reason: "D2 decided" })).resolves.toMatchObject({ ok: false });
    expect(mockedFetch).not.toHaveBeenCalled();
    mockedStaff.mockResolvedValue("staff");
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { ...catalog, enforcement: [{ gate: "seats", mode: "enforce", updatedAt: null }] } }));
    const result = await setEnforcementAction("seats", { mode: "enforce", reason: " D2 decided ", organizationId: "a".repeat(24) });
    const [url, init] = mockedFetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/v1\/admin\/plan-catalog\/enforcement\/seats$/);
    expect(init).toMatchObject({ method: "PUT" });
    expect(JSON.parse(String(init?.body))).toEqual({ mode: "enforce", reason: "D2 decided" });
    expect(result).toMatchObject({ ok: true, data: { enforcement: [{ gate: "seats", mode: "enforce" }] } });
    // A backend without the route: nothing was changed, and staff are told so.
    mockedFetch.mockResolvedValue(json(404, { success: false }));
    await expect(setEnforcementAction("teams", { mode: "report_only", reason: "back off" })).resolves.toEqual({ ok: false, error: "This server can't switch plan checks yet. Nothing was changed." });
  });

  it("a network failure while switching a check is never reported as 'nothing was changed'", async () => {
    mockedFetch.mockRejectedValue(new Error("timeout"));
    const result = await setEnforcementAction("teams", { mode: "report_only", reason: "back off" });
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/may or may not have been saved/) });
  });

  it("reads and changes the grace period after a failed payment (phase 3b)", async () => {
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { graceDays: 7 } }));
    await expect(getGraceDaysAction()).resolves.toEqual({ ok: true, data: 7 });
    expect(String(mockedFetch.mock.calls[0][0])).toMatch(/\/api\/v1\/admin\/plan-catalog\/billing\/grace-days$/);
    // A backend without billing: the panel is left out, not an error.
    mockedFetch.mockResolvedValue(json(404, { success: false }));
    await expect(getGraceDaysAction()).resolves.toEqual({ ok: true, data: null });
    mockedFetch.mockRejectedValue(new Error("down"));
    await expect(getGraceDaysAction()).resolves.toMatchObject({ ok: false });

    mockedFetch.mockReset();
    for (const bad of [-1, 61, 2.5, "7"]) {
      await expect(setGraceDaysAction({ graceDays: bad, reason: "Board decided this" })).resolves.toMatchObject({ ok: false });
    }
    await expect(setGraceDaysAction({ graceDays: 10, reason: "short" })).resolves.toMatchObject({ ok: false });
    expect(mockedFetch).not.toHaveBeenCalled();
    mockedStaff.mockResolvedValue("not_staff");
    await expect(setGraceDaysAction({ graceDays: 10, reason: "Board decided this" })).resolves.toMatchObject({ ok: false });
    expect(mockedFetch).not.toHaveBeenCalled();

    mockedStaff.mockResolvedValue("staff");
    mockedFetch.mockResolvedValue(json(200, { success: true, data: { graceDays: 10 } }));
    await expect(setGraceDaysAction({ graceDays: 10, reason: " Board decided this ", extra: "x" })).resolves.toEqual({ ok: true, data: 10 });
    const [, init] = mockedFetch.mock.calls[0];
    expect(init).toMatchObject({ method: "PUT" });
    expect(JSON.parse(String(init?.body))).toEqual({ graceDays: 10, reason: "Board decided this" });
    mockedFetch.mockResolvedValue(json(400, { success: false, code: "INVALID_GRACE_DAYS" }));
    await expect(setGraceDaysAction({ graceDays: 10, reason: "Board decided this" })).resolves.toMatchObject({ ok: false, error: "The grace period is a whole number of days from 0 to 60." });
    mockedFetch.mockResolvedValue(json(404, { success: false }));
    await expect(setGraceDaysAction({ graceDays: 10, reason: "Board decided this" })).resolves.toEqual({ ok: false, error: "This server can't change the grace period yet. Nothing was changed." });
    mockedFetch.mockRejectedValue(new Error("timeout"));
    await expect(setGraceDaysAction({ graceDays: 10, reason: "Board decided this" })).resolves.toMatchObject({ ok: false, error: expect.stringMatching(/may or may not have been saved/) });
  });

  it("the grace panel opens with the value saved now, and a failed read is said, not hidden", () => {
    const panel = readFileSync(join(process.cwd(), "components/plans/GracePeriod.tsx"), "utf8");
    const open = panel.slice(panel.indexOf("const open = () => {"), panel.indexOf("const close ="));
    expect(open).toMatch(/setDays\(String\(graceDays\)\)/);
    const page = readFileSync(join(process.cwd(), "app/(page)/plans/page.tsx"), "utf8");
    expect(page).toMatch(/graceError=\{grace\.ok \? null : grace\.error\}/);
  });
});
