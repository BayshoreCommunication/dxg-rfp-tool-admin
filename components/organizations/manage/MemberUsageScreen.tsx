import Link from "next/link";
import { linkClass } from "@/components/organizations/manage/ManageChrome";
import { costLabel, featureLabel, shortMonth } from "@/lib/organizationBilling/detail";
import { memberManagementPath, memberStanding, memberStatusLabel } from "@/lib/organizationManagement/management";
import { busiestMonth, type MemberUsage } from "@/lib/organizationManagement/memberUsage";
import { countLabel } from "@/lib/plural";

/* Subscriptions phase 5d: one member's credits, AI runs, AI cost and proposals created per month
   over the last twelve months, from the one read this page makes. View only: counts and totals,
   no proposal content and no control. */

const card = "rounded-2xl border border-[#dce5ee] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]";
const number = (value: number) => value.toLocaleString("en-US");

export default function MemberUsageScreen({ organizationId, usage }: { organizationId: string; usage: MemberUsage }) {
  const name = usage.member.name ?? "Member with no name on file";
  const busiest = busiestMonth(usage.months);
  const peak = Math.max(1, ...usage.months.map((row) => row.credits));
  const first = usage.months[0]?.month;
  const last = usage.months[usage.months.length - 1]?.month;
  const months = [...usage.months].reverse();
  const range = first && last ? (first === last ? shortMonth(first) : `${shortMonth(first)} to ${shortMonth(last)}`) : "this period";
  // With a model that had no price, the cost shown is a floor.
  const partialCost = usage.unpricedModels.length > 0;
  const cost = (micros: number | null) => `AI cost ${partialCost && micros !== null ? "at least " : ""}${costLabel(micros)}`;
  const standing = memberStanding(usage.member.status);

  return (
    <div className="space-y-5">
      <section className={card} aria-labelledby="member-usage-title">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#007f86]">Member usage</p>
        <h1 id="member-usage-title" className="mt-1 break-words text-2xl font-extrabold tracking-[-0.03em] text-[#12213a]">
          <span className="sr-only">Usage for </span>
          {name}
        </h1>
        {standing !== "active" ? <p className="mt-1 text-sm font-semibold text-amber-800">Status: {memberStatusLabel(usage.member.status)}</p> : null}
        <p className="mt-1 text-sm text-slate-600">{range}, counted in UTC. Counts only: no proposal content is shown.</p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-4">
          {[
            ["Proposals created", number(usage.total.proposalsCreated)],
            ["AI credits", number(usage.total.credits)],
            ["AI runs", number(usage.total.runs)],
            ["AI cost", `${partialCost && usage.total.costMicros !== null ? "at least " : ""}${costLabel(usage.total.costMicros)}`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] font-bold uppercase tracking-[0.045em] text-slate-500">{label}</dt>
              <dd className="mt-1 text-xl font-extrabold tabular-nums text-[#20304b]">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-slate-600">
          {usage.total.runs === 0
            ? `No AI use in ${range}.`
            : busiest
              ? `Busiest month: ${shortMonth(busiest.month)}, with ${countLabel(busiest.credits, "credit")}.`
              : `No credits charged, from ${countLabel(usage.total.runs, "AI run")} without a credit rate.`}
        </p>
        {partialCost ? (
          <p className="mt-1 break-words text-sm text-amber-800">Costs are incomplete: {usage.unpricedModels.join(", ")} had no price on record.</p>
        ) : null}
        {usage.omitted > 0 ? (
          <p className="mt-1 text-sm text-amber-800">{countLabel(usage.omitted, "row")} couldn&apos;t be shown, so the totals cover more than the lists below.</p>
        ) : null}
      </section>

      <section className={card} aria-labelledby="member-usage-months">
        <h2 id="member-usage-months" className="text-base font-bold text-[#20304b]">By month</h2>
        <ol role="list" className="mt-2 divide-y divide-slate-100" aria-label="Usage by month, newest first">
          {months.map((row) => (
            <li key={row.month} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-sm font-semibold text-[#20304b]">{shortMonth(row.month)}</span>
                <span className="text-sm tabular-nums text-[#34445f]">
                  {countLabel(row.proposalsCreated, "proposal")} created · {countLabel(row.credits, "credit")} · {countLabel(row.runs, "AI run")} · {cost(row.costMicros)}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div className="h-full rounded-full bg-[#00aeb5]" style={{ width: `${Math.round((row.credits / peak) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ol>
        {usage.unratedRuns ? <p className="mt-3 text-sm text-slate-600">{countLabel(usage.unratedRuns, "AI run")} had no credit rate and counted as 0 credits.</p> : null}
      </section>

      <section className={card} aria-labelledby="member-usage-features">
        <h2 id="member-usage-features" className="text-base font-bold text-[#20304b]">By feature</h2>
        {usage.byFeature.length ? (
          <ul role="list" className="mt-2 divide-y divide-slate-100">
            {usage.byFeature.map((row) => (
              <li key={row.feature} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                <span className="font-semibold text-[#34445f]">{featureLabel(row.feature)}</span>
                <span className="tabular-nums text-[#20304b]">
                  {countLabel(row.credits, "credit")} · {countLabel(row.runs, "AI run")} · {cost(row.costMicros)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No AI use in {range}.</p>
        )}
      </section>

      <p className="text-sm">
        <Link href={memberManagementPath(organizationId, usage.member.userId)} prefetch={false} className={linkClass}>
          Back to {name}
        </Link>
      </p>
    </div>
  );
}
