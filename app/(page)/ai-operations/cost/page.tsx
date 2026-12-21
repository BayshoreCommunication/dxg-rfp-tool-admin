import { CircleDollarSign } from "lucide-react";
import Link from "next/link";
import { getPlatformAiCostAction } from "@/app/actions/platformAiCost";
import AdminPageHeader from "@/components/layout/AdminPageHeader";
import PlatformAiCostScreen from "@/components/ai/PlatformAiCostScreen";
import { costDaysOf } from "@/lib/aiCost/platformCost";

export const metadata = { title: "AI cost" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/* Subscriptions phase 5f. One read per page view (the backend records it on the RFPilot side). */
export default async function AiCostPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const days = costDaysOf(typeof query.days === "string" ? query.days : undefined);
  const result = await getPlatformAiCostAction(String(days));
  return (
    <div className="mx-auto w-full max-w-[1540px] space-y-6">
      <AdminPageHeader
        title="AI cost"
        eyebrow="AI administration"
        icon={CircleDollarSign}
        description="What AI costs RFPilot across every organization: tokens and provider cost by day, model and feature. Read-only."
      />
      <Link href="/ai-operations" prefetch={false} className="inline-block text-sm font-semibold text-[#008f96] underline-offset-2 hover:underline">
        Back to AI operations
      </Link>
      {result.ok ? (
        <PlatformAiCostScreen cost={result.data} />
      ) : (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{result.error}</p>
      )}
    </div>
  );
}
