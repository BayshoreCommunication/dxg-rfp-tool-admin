"use server";

import { BACKEND_URL } from "@/lib/config";
import { parseBillingOverview, type BillingOverview } from "@/lib/billing/overview";
import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import { checkStaffAdmin } from "@/lib/server/staffAdmin";

/* The admin billing overview (subscriptions phase 5a). Platform figures, not one organization's
   content, so no audit-per-view rules apply; the backend checks the staff account again and rate
   limits the read. Refusals map to fixed wording; backend message text is never shown. */

export type OverviewResult = { ok: true; data: BillingOverview } | { ok: false; error: string; status?: number };

const REFUSALS: Record<number, string> = {
  401: "Your session has ended. Sign in again.",
  403: "Only RFPilot staff can see billing.",
  429: "Too many requests. Wait a few minutes, then reload the page.",
};
const COULD_NOT_LOAD = "The billing overview couldn't be loaded. Try again.";

export async function getBillingOverviewAction(): Promise<OverviewResult> {
  const staff = await checkStaffAdmin();
  if (staff !== "staff") return { ok: false, error: staff === "signed_out" ? REFUSALS[401] : REFUSALS[403] };
  try {
    const response = await authenticatedBackendFetch(`${BACKEND_URL}/api/v1/admin/billing/overview`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const body = (await response.json().catch(() => null)) as { data?: unknown } | null;
    if (!response.ok) {
      // A 404 is a backend without the route yet.
      if (response.status === 404) return { ok: false, status: 404, error: "The billing overview isn't available on this server yet." };
      return { ok: false, status: response.status, error: REFUSALS[response.status] ?? COULD_NOT_LOAD };
    }
    const data = parseBillingOverview(body?.data);
    return data ? { ok: true, data } : { ok: false, error: COULD_NOT_LOAD };
  } catch {
    return { ok: false, error: COULD_NOT_LOAD };
  }
}
