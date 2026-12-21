import { ChartNoAxesCombined } from "lucide-react";
import Link from "next/link";
import { getBillingOverviewAction } from "@/app/actions/billingOverview";
import AdminPageHeader from "@/components/layout/AdminPageHeader";
import BillingOverviewScreen from "@/components/billing/BillingOverviewScreen";

export const metadata = { title: "Billing" };
export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const overview = await getBillingOverviewAction();
  return (
    <div className="mx-auto w-full max-w-[1540px] space-y-6">
      <AdminPageHeader
        title="Billing"
        eyebrow="Subscriptions"
        icon={ChartNoAxesCombined}
        description="Organizations by plan, recurring revenue at list price, this month's plan changes and failed payments. Read-only."
      />
      {/* The alerts page records each view on the RFPilot side: never prefetched. */}
      <Link href="/billing/alerts" prefetch={false} className="inline-block text-sm font-semibold text-[#008f96] underline-offset-2 hover:underline">
        Billing alerts
      </Link>
      {overview.ok ? (
        <BillingOverviewScreen overview={overview.data} now={new Date()} />
      ) : (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{overview.error}</p>
      )}
    </div>
  );
}
