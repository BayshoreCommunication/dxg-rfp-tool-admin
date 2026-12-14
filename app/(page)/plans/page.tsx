import { Layers } from "lucide-react";
import { getGraceDaysAction, getPlanCatalogAction, getPlanCatalogHistoryAction } from "@/app/actions/planCatalog";
import AdminPageHeader from "@/components/layout/AdminPageHeader";
import PlanCatalogScreen from "@/components/plans/PlanCatalogScreen";

export const metadata = { title: "Plans" };
export const dynamic = "force-dynamic";

export default async function PlansPage() {
  const [catalog, history, grace] = await Promise.all([getPlanCatalogAction(), getPlanCatalogHistoryAction(), getGraceDaysAction()]);
  return (
    <div className="mx-auto w-full max-w-[1540px] space-y-6">
      <AdminPageHeader
        title="Plans"
        eyebrow="Subscriptions"
        icon={Layers}
        description="Plans, their limits and features, and the credit rates behind AI usage. Changes are drafted, reviewed and published; a published version never changes."
      />
      {catalog.ok ? (
        <PlanCatalogScreen
          catalog={catalog.data}
          history={history.ok ? history.data : null}
          graceDays={grace.ok ? grace.data : null}
          graceError={grace.ok ? null : grace.error}
        />
      ) : (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{catalog.error}</p>
      )}
    </div>
  );
}
