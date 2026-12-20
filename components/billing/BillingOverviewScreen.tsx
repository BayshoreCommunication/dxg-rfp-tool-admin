import Link from "next/link";
import { countLabel } from "@/lib/plural";
import { dayLabel, daysLeftLabel, monthLabel, moneyLabel, type BillingOverview } from "@/lib/billing/overview";
import { card, label, td, th } from "@/components/plans/styles";

/* Subscriptions phase 5a: platform billing at a glance for RFPilot staff. Read-only: no control
   here changes anything. Revenue is at list price; Stripe's own reports are the books. */

const stat = "mt-2 text-2xl font-extrabold tracking-tight text-[#20304b]";
const muted = "text-sm text-slate-500";

function Stat({ title, value, note }: { title: string; value: string; note?: string }) {
  return (
    <div className={card}>
      <p className={label}>{title}</p>
      <p className={stat}>{value}</p>
      {note ? <p className={`mt-1 ${muted}`}>{note}</p> : null}
    </div>
  );
}

export default function BillingOverviewScreen({ overview, now }: { overview: BillingOverview; now: Date }) {
  const { organizations, revenue, thisMonth, payments } = overview;
  const [main, ...others] = revenue.byCurrency;
  // Paying includes subscriptions with no list price: they hold their plan, only revenue leaves them out.
  const paying = revenue.subscriptions.month + revenue.subscriptions.year + revenue.unpriced;
  const priceNote = [`${revenue.subscriptions.month.toLocaleString("en-US")} billed monthly`, `${revenue.subscriptions.year.toLocaleString("en-US")} billed yearly`];
  if (revenue.unpriced) priceNote.push(`${revenue.unpriced.toLocaleString("en-US")} without a list price (not in revenue)`);
  const otherCurrencies = others.map((row) => `${moneyLabel(row.mrrCents, row.currency)} ${row.currency.toUpperCase()}`).join(", ");
  const movement: Array<[string, number]> = [
    ["New subscriptions", thisMonth.newSubscriptions],
    ["Upgrades", thisMonth.upgrades],
    ["Downgrades", thisMonth.downgrades],
    ["Cancellations", thisMonth.cancellations],
    ["Moved to the free trial after a failed payment", thisMonth.fellBackAfterGrace],
    ["Plan changes by RFPilot staff", thisMonth.staffChanges],
  ];

  return (
    <div className="space-y-6">
      <section aria-label="Revenue" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          title="Monthly recurring revenue"
          value={main ? moneyLabel(main.mrrCents, main.currency) : moneyLabel(0, "usd")}
          note={otherCurrencies ? `At list price. Also ${otherCurrencies}` : "At list price"}
        />
        <Stat
          title="Annual recurring revenue"
          value={main ? moneyLabel(main.arrCents, main.currency) : moneyLabel(0, "usd")}
          note={others.length ? `Monthly × 12, in ${(main?.currency ?? "usd").toUpperCase()} only` : "Monthly × 12"}
        />
        <Stat
          title="Paying subscriptions"
          value={paying.toLocaleString("en-US")}
          note={priceNote.join(", ")}
        />
        <Stat
          title="Failed payments"
          value={(payments.inGraceTotal + payments.pastGrace).toLocaleString("en-US")}
          note={`${payments.inGraceTotal.toLocaleString("en-US")} in the ${payments.graceDays}-day grace period, ${payments.pastGrace.toLocaleString("en-US")} past it`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="this-month" className={card}>
          <h2 id="this-month" className="text-base font-bold text-[#20304b]">Plan changes in {monthLabel(overview.month)}</h2>
          <p className={muted}>From billing and staff records, counted in UTC.</p>
          <dl className="mt-4 divide-y divide-slate-100">
            {movement.map(([name, value]) => (
              <div key={name} className="flex items-center justify-between gap-4 py-2 text-sm">
                <dt className="text-[#34445f]">{name}</dt>
                <dd className="font-bold tabular-nums text-[#20304b]">{value.toLocaleString("en-US")}</dd>
              </div>
            ))}
          </dl>
          {thisMonth.truncated ? <p className={`mt-3 ${muted}`}>Only the latest 10,000 changes were counted: the real numbers are higher.</p> : null}
        </section>

        <section aria-labelledby="by-plan" className={card}>
          <h2 id="by-plan" className="text-base font-bold text-[#20304b]">Organizations by plan</h2>
          <p className={muted}>
            {countLabel(organizations.total, "active organization")}
            {organizations.exempt ? `, ${organizations.exempt.toLocaleString("en-US")} of them held by RFPilot without plan limits (not in the table)` : ""}.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[320px]">
              <thead>
                <tr className="border-b border-slate-200">
                  <th scope="col" className={th}>Plan</th>
                  <th scope="col" className={`${th} text-right`}>Organizations</th>
                  <th scope="col" className={`${th} text-right`}>Paying</th>
                </tr>
              </thead>
              <tbody>
                {organizations.byPlan.map((row) => (
                  <tr key={row.key} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className={`${td} text-left font-semibold`}>{row.name}</th>
                    <td className={`${td} text-right tabular-nums`}>{row.organizations.toLocaleString("en-US")}</td>
                    <td className={`${td} text-right tabular-nums`}>{row.subscribed.toLocaleString("en-US")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section aria-labelledby="in-grace" className={card}>
        <h2 id="in-grace" className="text-base font-bold text-[#20304b]">In the grace period</h2>
        <p className={muted}>
          Their last payment failed. They keep their plan until the date shown, then move to the free trial until they pay.
        </p>
        {payments.inGraceTotal > payments.inGrace.length ? (
          <p className={`mt-2 ${muted}`}>Showing the first {payments.inGrace.length} of {payments.inGraceTotal.toLocaleString("en-US")}, soonest end first.</p>
        ) : null}
        {payments.inGrace.length === 0 ? (
          <p className="mt-4 text-sm text-[#34445f]">No organization is in its grace period.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px]">
              <thead>
                <tr className="border-b border-slate-200">
                  <th scope="col" className={th}>Organization</th>
                  <th scope="col" className={th}>Plan</th>
                  <th scope="col" className={th}>Payment failed</th>
                  <th scope="col" className={th}>Grace period ends</th>
                </tr>
              </thead>
              <tbody>
                {payments.inGrace.map((row) => (
                  <tr key={row.organizationId} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className={`${td} text-left font-semibold`}>
                      {/* The detail page records each view: never prefetched. */}
                      <Link href={`/organizations/${row.organizationId}`} prefetch={false} className="text-[#008f96] underline-offset-2 hover:underline">
                        {row.name}
                      </Link>
                    </th>
                    <td className={td}>{row.planName}</td>
                    <td className={td}>{dayLabel(row.pastDueSince)}</td>
                    <td className={td}>
                      {dayLabel(row.graceEndsAt)} <span className="text-slate-500">({daysLeftLabel(row.graceEndsAt, now)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className={muted}>
        Revenue is at each plan version&apos;s list price, without discounts, tax or refunds: Stripe&apos;s reports are the books. Figures as of {dayLabel(overview.asOf)}, {new Date(overview.asOf).toISOString().slice(11, 16)} UTC.
      </p>
    </div>
  );
}
