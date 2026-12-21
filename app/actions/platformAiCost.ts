"use server";

import { BACKEND_URL } from "@/lib/config";
import { costDaysOf, parsePlatformAiCost, type PlatformAiCost } from "@/lib/aiCost/platformCost";
import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import { checkStaffAdmin } from "@/lib/server/staffAdmin";

/* Platform AI cost (subscriptions phase 5f). The backend records each read in the staff
   organization and limits it to 30 per 15 minutes: no caching, one read per page view, and no
   prefetch of the page. Refusals map to fixed wording; backend message text is never shown. */

export type AiCostResult = { ok: true; data: PlatformAiCost } | { ok: false; error: string; status?: number };

const REFUSALS: Record<number, string> = {
  401: "Your session has ended. Sign in again.",
  403: "Only RFPilot staff can see AI cost.",
  429: "Too many requests. Wait a few minutes, then reload the page.",
};
const COULD_NOT_LOAD = "AI cost couldn't be loaded. Try again.";

export async function getPlatformAiCostAction(daysInput: unknown): Promise<AiCostResult> {
  const staff = await checkStaffAdmin();
  if (staff !== "staff") return { ok: false, error: staff === "signed_out" ? REFUSALS[401] : REFUSALS[403] };
  // Only 7, 30 or 90 reach the backend: anything else is read as 30.
  const days = costDaysOf(daysInput);
  try {
    const response = await authenticatedBackendFetch(`${BACKEND_URL}/api/v1/admin/ai-cost?days=${days}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const body = (await response.json().catch(() => null)) as { data?: unknown } | null;
    if (!response.ok) {
      if (response.status === 404) return { ok: false, status: 404, error: "AI cost isn't available on this server yet." };
      return { ok: false, status: response.status, error: REFUSALS[response.status] ?? COULD_NOT_LOAD };
    }
    const data = parsePlatformAiCost(body?.data, days);
    return data ? { ok: true, data } : { ok: false, error: COULD_NOT_LOAD };
  } catch {
    return { ok: false, error: COULD_NOT_LOAD };
  }
}
