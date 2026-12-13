import { Layers } from "lucide-react";
import Link from "next/link";
import { getPlanCatalogAction } from "@/app/actions/planCatalog";
import AdminPageHeader from "@/components/layout/AdminPageHeader";
import PlanEditor from "@/components/plans/PlanEditor";
import { PLAN_KEY } from "@/lib/planCatalog";

export const dynamic = "force-dynamic";

export default async function PlanPage({ params }: { params: Promise<{ planKey: string }> }) {
  const { planKey } = await params;
  const catalog = PLAN_KEY.test(planKey) ? await getPlanCatalogAction() : null;
  const plan = catalog?.ok ? catalog.data.plans.find((entry) => entry.key === planKey) : undefined;
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6">
      <Link href="/plans" prefetch={false} className="text-sm font-semibold text-[#008f96] hover:underline">← All plans</Link>
      <AdminPageHeader
        title={plan ? plan.name : "Plan"}
        eyebrow={plan ? `Plan · ${plan.key}` : "Plan"}
        icon={Layers}
        description="Edit the draft, review what publishing it changes, and publish. Organizations move to a new version at renewal unless you choose now."
      />
      {catalog && !catalog.ok ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{catalog.error}</p>
      ) : plan && catalog?.ok ? (
        <PlanEditor plan={plan} registry={catalog.data.registry} />
      ) : (
        <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">There is no plan with this key.</p>
      )}
    </div>
  );
}
