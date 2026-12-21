import { BellRing } from "lucide-react";
import Link from "next/link";
import { getBillingAlertsAction } from "@/app/actions/billingAlerts";
import AdminPageHeader from "@/components/layout/AdminPageHeader";
import BillingAlertsScreen from "@/components/billing/BillingAlertsScreen";

export const metadata = { title: "Billing alerts" };
export const dynamic = "force-dynamic";

/* Subscriptions phase 5e. One read per page view (the backend records it on the RFPilot side). */
export default async function BillingAlertsPage() {
  const result = await getBillingAlertsAction();
  return (
    <div className="mx-auto w-full max-w-[1540px] space-y-6">
      <AdminPageHeader
        title="Billing alerts"
        eyebrow="Subscriptions"
        icon={BellRing}
        description="Unusual AI usage, AI costing more than an organization pays, Stripe webhooks that didn't finish and plans the nightly Stripe check corrected. Worked out when you open this page; read-only."
      />
      <Link href="/billing" prefetch={false} className="inline-block text-sm font-semibold text-[#008f96] underline-offset-2 hover:underline">
        Back to the billing overview
      </Link>
      {result.ok ? (
        <BillingAlertsScreen alerts={result.data} />
      ) : (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{result.error}</p>
      )}
    </div>
  );
}
