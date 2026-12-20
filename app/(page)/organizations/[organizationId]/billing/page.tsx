import { getOrganizationBillingAction } from "@/app/actions/organizationContent";
import { ContentFailureState, ContentFrame } from "@/components/organizations/content/ContentChrome";
import BillingDetail from "@/components/organizations/content/BillingDetail";
import { isContentId, loadBillingPage, organizationBillingPath } from "@/lib/organizationContent/content";

export const metadata = { title: "Usage and billing" };
// One recorded read per view: rendered for every request, never prefetched, and it asks the
// backend for this tab's one read alone.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ organizationId: string }> };

export default async function OrganizationBillingPage({ params }: Props) {
  const { organizationId } = await params;
  const result = await loadBillingPage({ billing: getOrganizationBillingAction }, organizationId);
  const known = isContentId(organizationId) ? organizationId : null;
  return (
    <ContentFrame organizationId={known} active="billing">
      {result.ok ? (
        <BillingDetail detail={result.data} now={new Date()} />
      ) : (
        <ContentFailureState failure={result.failure} kind="billing" retryHref={known ? organizationBillingPath(known) : undefined} />
      )}
    </ContentFrame>
  );
}
