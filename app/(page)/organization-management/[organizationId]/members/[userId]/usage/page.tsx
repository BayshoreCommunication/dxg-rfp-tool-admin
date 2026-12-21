import { getManagedMemberUsageAction } from "@/app/actions/organizationManagement";
import { ManageFailureState, ManageFrame } from "@/components/organizations/manage/ManageChrome";
import MemberUsageScreen from "@/components/organizations/manage/MemberUsageScreen";
import { isManagementId } from "@/lib/organizationManagement/management";
import { loadMemberUsagePage, memberUsagePath } from "@/lib/organizationManagement/memberUsage";

export const metadata = { title: "Member usage" };
// The member usage read is recorded on the RFPilot side: the page is rendered for every request,
// links into it opt out of prefetching, and it asks the backend for this one read alone.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ organizationId: string; userId: string }> };

export default async function MemberUsagePage({ params }: Props) {
  const { organizationId, userId } = await params;
  const result = await loadMemberUsagePage({ usage: getManagedMemberUsageAction }, organizationId, userId);
  const known = isManagementId(organizationId) ? organizationId : null;

  return (
    <ManageFrame organizationId={known} viewOnly>
      {result.ok ? (
        <MemberUsageScreen organizationId={organizationId} usage={result.data} />
      ) : (
        <ManageFailureState viewOnly refusal={result} retryHref={known && isManagementId(userId) ? memberUsagePath(known, userId) : undefined} />
      )}
    </ManageFrame>
  );
}
