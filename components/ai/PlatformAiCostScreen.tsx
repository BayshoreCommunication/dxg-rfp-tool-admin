import Link from "next/link";
import { countLabel } from "@/lib/plural";
import { dayLabel } from "@/lib/billing/overview";
import { COST_DAYS, costWithUnpriced, featureName, tokensLabel, type CostTotals, type PlatformAiCost } from "@/lib/aiCost/platformCost";
import { card, label } from "@/components/plans/styles";

/* Subscriptions phase 5f: what AI costs RFPilot across every organization. Read-only. The day
   choices are links, each a new read (recorded on the RFPilot side): never prefetched. No
   organization is named: these are the platform's sums. */

const muted = "text-sm text-slate-500";
/** "1 token", "980 tokens", "1.2M tokens". */
const tokensWord = (tokens: number) => (tokens === 1 ? "1 token" : `${tokensLabel(tokens)} tokens`);

const figures = (row: CostTotals) =>
  `${costWithUnpriced(row)} · ${countLabel(row.attempts, "attempt")}, ${row.succeeded.toLocaleString("en-US")} succeeded · ${tokensLabel(row.inputTokens)} in, ${tokensLabel(row.outputTokens)} out`;

function Breakdown({ id, title, rows }: { id: string; title: string; rows: Array<{ key: string; name: string; totals: CostTotals }> }) {
  return (
    <section aria-labelledby={id} className={card}>
      <h2 id={id} className="text-base font-bold text-[#20304b]">{title}</h2>
      {rows.length === 0 ? (
        <p className={`mt-2 ${muted}`}>No AI use in this period.</p>
      ) : (
        <ul role="list" className="mt-3 divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.key} className="py-3 text-sm">
              <p className="break-words font-semibold text-slate-800">{row.name}</p>
              <p className="mt-1 break-words text-slate-600">{figures(row.totals)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function PlatformAiCostScreen({ cost }: { cost: PlatformAiCost }) {
  const { total, organizations } = cost;
  const peak = Math.max(0, ...cost.byDay.map((row) => row.costMicros));
  const days = [...cost.byDay].reverse();
  const today = cost.asOf.slice(0, 10);
  return (
    <div className="space-y-6">
      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {COST_DAYS.map((option) => (
          <Link
            key={option}
            href={`/ai-operations/cost?days=${option}`}
            prefetch={false}
            aria-current={option === cost.days ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${option === cost.days ? "bg-[#008f96] text-white" : "border border-slate-300 text-slate-700 hover:bg-slate-50"}`}
          >
            Last {option} days
          </Link>
        ))}
      </nav>

      <section aria-labelledby="cost-summary" className={card}>
        <h2 id="cost-summary" className={label}>Summary</h2>
        <dl className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Provider cost", costWithUnpriced(total)],
            ["Attempts", `${total.attempts.toLocaleString("en-US")} (${total.succeeded.toLocaleString("en-US")} succeeded)`],
            ["Input tokens", total.inputTokens.toLocaleString("en-US")],
            ["Output tokens", total.outputTokens.toLocaleString("en-US")],
          ].map(([name, value]) => (
            <div key={name}>
              <dt className={label}>{name}</dt>
              <dd className="mt-1 text-xl font-extrabold tracking-tight text-[#20304b]">{value}</dd>
            </div>
          ))}
        </dl>
        <p className={`mt-3 ${muted}`}>
          {dayLabel(cost.from)} to {dayLabel(cost.to)} (UTC days, today so far), across {countLabel(organizations.checked, "organization")}. Every
          provider attempt counts, retries and failures included, as the provider bills them. Cost uses the model price in effect at the start of
          each day; check it against the provider&apos;s invoice.
        </p>
        {total.unpricedTokens > 0 ? (
          <p className="mt-2 break-words text-sm text-amber-800">
            {cost.unpricedModels.length ? `No price in effect for ${cost.unpricedModels.join(", ")} on some days` : "Some models had no price in effect on some days"}:{" "}
            {countLabel(total.unpricedTokens, "token")} aren&apos;t in the cost, which is why it reads &ldquo;at least&rdquo;. Add a price on the Plans
            page, starting on or before the first day you want costed.
          </p>
        ) : null}
        {organizations.truncated ? (
          <p className="mt-2 text-sm text-amber-800">Only the first {countLabel(organizations.checked, "organization")} are counted; there are more.</p>
        ) : null}
        {organizations.failed > 0 ? (
          <p className="mt-2 text-sm text-amber-800">{countLabel(organizations.failed, "organization")} couldn&apos;t be read, so the figures are too low.</p>
        ) : null}
        {cost.omitted > 0 ? (
          <p className="mt-2 text-sm text-amber-800">{countLabel(cost.omitted, "row")} couldn&apos;t be shown, so the summary covers more than the lists below.</p>
        ) : null}
      </section>

      <section aria-labelledby="cost-by-day" className={card}>
        <h2 id="cost-by-day" className="text-base font-bold text-[#20304b]">By day, newest first</h2>
        {days.length === 0 ? <p className={`mt-2 ${muted}`}>No days to show.</p> : null}
        <ol role="list" className="mt-3 divide-y divide-slate-100">
          {days.map((row) => (
            <li key={row.day} className="py-2 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-semibold text-slate-800">
                  {dayLabel(`${row.day}T00:00:00Z`)}
                  {row.day === today ? " (so far)" : ""}
                </span>
                <span className="text-slate-600">
                  {costWithUnpriced(row)} · {countLabel(row.attempts, "attempt")} · {tokensWord(row.inputTokens + row.outputTokens)}
                </span>
              </div>
              <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-slate-100">
                <div className="h-1.5 rounded-full bg-[#00a6ad]" style={{ width: `${peak ? Math.round((row.costMicros / peak) * 100) : 0}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Breakdown id="cost-by-model" title="By model" rows={cost.byModel.map((row) => ({ key: row.model, name: row.model, totals: row }))} />
        <Breakdown id="cost-by-feature" title="By feature" rows={cost.byFeature.map((row) => ({ key: row.feature, name: featureName(row.feature), totals: row }))} />
      </div>
    </div>
  );
}
