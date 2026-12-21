/* Subscriptions phase 5d: one member's usage over time, for the staff member usage page. A
   defensive reading of GET /api/v1/admin/organizations/:organizationId/members/:userId/usage
   (counts and totals only: no proposal content, no email). Pure, tested. */

import { isManagementId, memberManagementPath, refused, type ManagementResult } from "@/lib/organizationManagement/management";

export type UsageTotals = { runs: number; credits: number; inputTokens: number; outputTokens: number; costMicros: number | null };
export type MemberUsageMonth = { month: string; proposalsCreated: number } & UsageTotals;
export type MemberUsage = {
  organizationId: string;
  member: { userId: string; name: string | null; status: string };
  months: MemberUsageMonth[];
  byFeature: Array<{ feature: string } & UsageTotals>;
  total: UsageTotals & { proposalsCreated: number };
  unpricedModels: string[];
  unratedRuns: number;
  /** Month and feature rows the answer had that couldn't be read: the totals then cover more than the rows. */
  omitted: number;
};

export const memberUsagePath = (organizationId: string, userId: string): string => `${memberManagementPath(organizationId, userId)}/usage`;

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
const text = (value: unknown, max: number): string | null => (typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const totalsOf = (row: Record<string, unknown> | null): UsageTotals | null => {
  const runs = whole(row?.runs);
  const credits = whole(row?.credits);
  const inputTokens = whole(row?.inputTokens);
  const outputTokens = whole(row?.outputTokens);
  const costMicros = row?.costMicros === null ? null : whole(row?.costMicros);
  if (runs === null || credits === null || inputTokens === null || outputTokens === null) return null;
  if (row?.costMicros !== null && costMicros === null) return null;
  return { runs, credits, inputTokens, outputTokens, costMicros };
};

/** The page's data, or null when the answer isn't one for this member of this organization. */
export const parseMemberUsage = (value: unknown, organizationId: string, userId: string): MemberUsage | null => {
  const data = objectOf(value);
  const member = objectOf(data?.member);
  const totalRow = objectOf(data?.total);
  const total = totalsOf(totalRow);
  const totalProposals = whole(totalRow?.proposalsCreated);
  if (!data || data.organizationId !== organizationId || !member || member.userId !== userId || !total || totalProposals === null) return null;
  const listedMonths = Array.isArray(data.months) ? data.months.slice(0, 24) : [];
  const listedFeatures = Array.isArray(data.byFeature) ? data.byFeature.slice(0, 50) : [];
  const parsedMonths = listedMonths.flatMap((entry) => {
    const row = objectOf(entry);
    const totals = totalsOf(row);
    const proposalsCreated = whole(row?.proposalsCreated);
    return row && totals && proposalsCreated !== null && typeof row.month === "string" && MONTH.test(row.month)
      ? [{ month: row.month, proposalsCreated, ...totals }]
      : [];
  });
  // Oldest first, one row per month: the page reads the first and last as the range.
  const seen = new Set<string>();
  const months = parsedMonths
    .sort((a, b) => a.month.localeCompare(b.month))
    .filter((row) => (seen.has(row.month) ? false : (seen.add(row.month), true)));
  if (months.length === 0) return null;
  const byFeature = listedFeatures.flatMap((entry) => {
    const row = objectOf(entry);
    const totals = totalsOf(row);
    const feature = text(row?.feature, 60);
    return totals && feature ? [{ feature, ...totals }] : [];
  });
  return {
    organizationId,
    member: { userId, name: text(member.name, 120), status: text(member.status, 40) ?? "unknown" },
    months,
    byFeature,
    total: { ...total, proposalsCreated: totalProposals },
    unpricedModels: (Array.isArray(data.unpricedModels) ? data.unpricedModels : []).flatMap((model) => { const m = text(model, 100); return m ? [m] : []; }).slice(0, 20),
    unratedRuns: whole(data.unratedRuns) ?? 0,
    omitted: listedMonths.length - parsedMonths.length + (listedFeatures.length - byFeature.length),
  };
};

/** The member usage page: one read, never asked for an address that is not made of ids. */
export const loadMemberUsagePage = async (
  reads: { usage(organizationId: string, userId: string): Promise<ManagementResult<MemberUsage>> },
  organizationId: string,
  userId: string,
): Promise<ManagementResult<MemberUsage>> => {
  if (!isManagementId(organizationId) || !isManagementId(userId)) return refused("invalid_id");
  return reads.usage(organizationId, userId);
};

/** The busiest month by credits; null when no credits were charged (there may still have been unrated runs). */
export const busiestMonth = (months: MemberUsageMonth[]): MemberUsageMonth | null =>
  months.reduce<MemberUsageMonth | null>((best, row) => (row.credits > 0 && (!best || row.credits > best.credits) ? row : best), null);
