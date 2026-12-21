"use server";

import { BACKEND_URL } from "@/lib/config";
import { parseBillingAlerts, type BillingAlerts } from "@/lib/billing/alerts";
import { authenticatedBackendFetch } from "@/lib/server/backendClient";
import { checkStaffAdmin } from "@/lib/server/staffAdmin";

/* The staff billing alerts (subscriptions phase 5e). The backend records each read in the staff
   organization and limits it to 30 per 15 minutes: no caching, one read per page view, and no
   prefetch of the page. Refusals map to fixed wording; backend message text is never shown. */

export type AlertsResult = { ok: true; data: BillingAlerts } | { ok: false; error: string; status?: number };

const REFUSALS: Record<number, string> = {
  401: "Your session has ended. Sign in again.",
  403: "Only RFPilot staff can see billing alerts.",
  429: "Too many requests. Wait a few minutes, then reload the page.",
};
const COULD_NOT_LOAD = "The billing alerts couldn't be loaded. Try again.";

export async function getBillingAlertsAction(): Promise<AlertsResult> {
  const staff = await checkStaffAdmin();
  if (staff !== "staff") return { ok: false, error: staff === "signed_out" ? REFUSALS[401] : REFUSALS[403] };
  try {
    const response = await authenticatedBackendFetch(`${BACKEND_URL}/api/v1/admin/billing/alerts`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const body = (await response.json().catch(() => null)) as { data?: unknown } | null;
    if (!response.ok) {
      // A 404 is a backend without the route yet.
      if (response.status === 404) return { ok: false, status: 404, error: "Billing alerts aren't available on this server yet." };
      return { ok: false, status: response.status, error: REFUSALS[response.status] ?? COULD_NOT_LOAD };
    }
    const data = parseBillingAlerts(body?.data);
    return data ? { ok: true, data } : { ok: false, error: COULD_NOT_LOAD };
  } catch {
    return { ok: false, error: COULD_NOT_LOAD };
  }
}
