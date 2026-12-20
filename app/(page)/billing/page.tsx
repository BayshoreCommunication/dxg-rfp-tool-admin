import { ChartNoAxesCombined } from "lucide-react";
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
      {overview.ok ? (
        <BillingOverviewScreen overview={overview.data} now={new Date()} />
      ) : (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{overview.error}</p>
      )}
    </div>
  );
}
