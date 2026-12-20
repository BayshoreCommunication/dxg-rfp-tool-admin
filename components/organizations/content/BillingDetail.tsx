import { ExternalLink, ReceiptText } from "lucide-react";
import { ContentBadge, ContentCard } from "@/components/organizations/content/ContentChrome";
import {
  billingStatusLabel,
  centsLabel,
  costLabel,
  featureLabel,
  invoiceStatusLabel,
  marginOf,
  meterPercent,
  shortMonth,
  type Meter,
  type OrganizationBilling,
  type UsageTotals,
} from "@/lib/organizationBilling/detail";
import { countLabel } from "@/lib/plural";

/* Subscriptions phase 5c: one organization's Usage and billing tab. View only: account figures and
   AI usage (no proposal content), and links out to Stripe's own dashboard, where staff with a Stripe
   login see the customer and invoices. Nothing here changes the organization. */

const card = "rounded-2xl border border-[#dce5ee] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]";
const label = "text-[11px] font-bold uppercase tracking-[0.045em] text-slate-500";
const th = "px-3 py-2 text-left text-[11px] font-bold uppercase tracking-[0.045em] text-slate-500";
const td = "px-3 py-2 text-sm text-[#20304b] tabular-nums";

const dateLabel = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

function MeterLine({ name, meter }: { name: string; meter: Meter }) {
  const percent = meterPercent(meter);
  const tone = percent === null ? "" : percent >= 100 ? "bg-rose-500" : percent >= 80 ? "bg-amber-500" : "bg-[#00aeb5]";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold text-[#34445f]">{name}</span>
        <span className="tabular-nums text-[#20304b]">
          {meter.used.toLocaleString("en-US")}
          {meter.limit === null ? " · no limit" : ` of ${meter.limit.toLocaleString("en-US")}`}
        </span>
      </div>
      {percent !== null && meter.limit !== null ? (
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label={`${name} used`}
          aria-valuemin={0}
          aria-valuemax={meter.limit}
          aria-valuenow={Math.min(meter.used, meter.limit)}
        >
          <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} />
        </div>
      ) : null}
    </div>
  );
}

function UsageTable({ caption, first, rows }: { caption: string; first: string; rows: Array<{ key: string; label: string } & UsageTotals> }) {
  return (
    // Focusable so a keyboard can scroll it sideways on a phone.
    <div className="overflow-x-auto" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full min-w-[520px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-slate-200">
            <th scope="col" className={th}>{first}</th>
            <th scope="col" className={`${th} text-right`}>Credits</th>
            <th scope="col" className={`${th} text-right`}>AI runs</th>
            <th scope="col" className={`${th} text-right`}>Tokens</th>
            <th scope="col" className={`${th} text-right`}>AI cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-slate-100 last:border-0">
              <th scope="row" className={`${td} text-left font-semibold`}>{row.label}</th>
              <td className={`${td} text-right`}>{row.credits.toLocaleString("en-US")}</td>
              <td className={`${td} text-right`}>{row.runs.toLocaleString("en-US")}</td>
              <td className={`${td} text-right`}>{(row.inputTokens + row.outputTokens).toLocaleString("en-US")}</td>
              <td className={`${td} text-right`}>{costLabel(row.costMicros)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function BillingDetail({ detail, now }: { detail: OrganizationBilling; now: Date }) {
  const { billing, usage } = detail;
  const status = billingStatusLabel(billing);
  const tone = status === "Subscribed" ? "good" : status === "Payment failed" ? "danger" : status === "Canceling" ? "warning" : "neutral";
  // A full month's list price against this month's AI so far; nothing is shown while a payment has failed.
  const margin = billing.status === "past_due" ? null : marginOf(detail);
  const when = billing.status === "past_due" && billing.graceEndsAt
    ? `Grace period ends ${dateLabel(billing.graceEndsAt)}`
    : billing.renewsAt
      ? `${billing.cancelsAtPeriodEnd ? "Ends" : "Renews"} ${dateLabel(billing.renewsAt)}`
      : null;
  const months = [...usage.byMonth].reverse();

  return (
    <ContentCard
      icon={ReceiptText}
      title="Usage and billing"
      description={`${detail.plan.name}${detail.plan.version ? ` (version ${detail.plan.version})` : ""}${detail.exempt ? ", held by RFPilot without plan limits" : ""}. Usage shows the last six months, counted in UTC.`}
      controls={detail.stripe ? (
        <a href={detail.stripe.dashboardUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#008f96] underline-offset-2 hover:underline">
          Open in Stripe <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : undefined}
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="grid gap-4 lg:grid-cols-3">
          <section aria-labelledby="billing-status" className={card}>
            <h2 id="billing-status" className={label}>Billing</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ContentBadge tone={tone}>{status}</ContentBadge>
              {detail.interval ? <span className="text-sm text-slate-600">Billed {detail.interval === "year" ? "yearly" : "monthly"}</span> : null}
            </div>
            {when ? <p className="mt-2 text-sm text-[#34445f]">{when}</p> : null}
            <p className="mt-2 text-sm text-slate-600">
              {detail.revenue
                ? `${centsLabel(detail.revenue.monthlyCents, detail.revenue.currency)} a month at list price`
                : billing.status === "none" || !detail.stripe
                  ? "Not paying through Stripe"
                  : "No list price on record for this plan version"}
            </p>
          </section>

          <section aria-labelledby="billing-limits" className={card}>
            <h2 id="billing-limits" className={label}>Limits{billing.period ? ` (${shortMonth(billing.period)})` : ""}</h2>
            <div className="mt-3 space-y-3">
              <MeterLine name="Proposals" meter={billing.usage.proposals} />
              {billing.usage.aiCredits ? <MeterLine name="AI credits" meter={billing.usage.aiCredits} /> : null}
              <MeterLine name="Seats" meter={billing.usage.seats} />
            </div>
          </section>

          <section aria-labelledby="billing-margin" className={card}>
            <h2 id="billing-margin" className={label}>Margin, {shortMonth(detail.margin.month)} so far</h2>
            {margin ? (
              <>
                <p className={`mt-2 text-2xl font-extrabold tracking-tight ${margin.marginCents < 0 ? "text-rose-700" : "text-[#20304b]"}`}>
                  {margin.marginCents < 0 ? "−" : ""}{centsLabel(Math.abs(margin.marginCents), "usd")}
                  {margin.share !== null ? <span className="ml-2 text-sm font-semibold text-slate-500">{margin.share}% of list price</span> : null}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {centsLabel(margin.revenueCents, "usd")} list price less {costLabel(detail.margin.aiCostMicros)} of AI so far ({countLabel(detail.margin.credits, "credit")}).
                  Discounts and proration are not counted.
                </p>
                {margin.marginCents < 0 ? <p className="mt-1 text-sm font-semibold text-rose-700">This organization&apos;s AI costs more than it pays.</p> : null}
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-600">
                AI cost {costLabel(detail.margin.aiCostMicros)} ({countLabel(detail.margin.credits, "credit")}).{" "}
                {billing.status === "past_due"
                  ? "A payment has failed, so no margin is shown."
                  : detail.margin.aiCostMicros === null
                    ? "A model used has no price on record, so the cost isn't known."
                    : detail.revenue ? "The price isn't in US dollars, so no margin is shown." : "No price to compare it with."}
              </p>
            )}
          </section>
        </div>

        <section aria-labelledby="usage-months" className={card}>
          <h2 id="usage-months" className="text-base font-bold text-[#20304b]">By month</h2>
          {months.length ? (
            <UsageTable caption="AI usage by month" first="Month" rows={months.map((row) => ({ key: row.month, label: shortMonth(row.month), ...row }))} />
          ) : (
            <p className="mt-2 text-sm text-slate-600">No AI usage in the last six months.</p>
          )}
          {usage.unpricedModels.length ? (
            <p className="mt-3 text-sm text-amber-800">Costs are incomplete: {usage.unpricedModels.join(", ")} had no price on record.</p>
          ) : null}
          {usage.unratedRuns ? <p className="mt-1 text-sm text-slate-600">{countLabel(usage.unratedRuns, "run")} had no credit rate and counted as 0 credits.</p> : null}
        </section>

        <div className="grid gap-5 xl:grid-cols-2">
          <section aria-labelledby="usage-features" className={card}>
            <h2 id="usage-features" className="text-base font-bold text-[#20304b]">By feature</h2>
            {usage.byFeature.length ? (
              <UsageTable caption="AI usage by feature" first="Feature" rows={usage.byFeature.map((row) => ({ key: row.feature, label: featureLabel(row.feature), ...row }))} />
            ) : (
              <p className="mt-2 text-sm text-slate-600">No AI usage in the last six months.</p>
            )}
          </section>
          <section aria-labelledby="usage-members" className={card}>
            <h2 id="usage-members" className="text-base font-bold text-[#20304b]">By member</h2>
            {usage.byMember.length ? (
              <UsageTable
                caption="AI usage by member"
                first="Member"
                rows={usage.byMember.map((row, index) => ({
                  key: row.actorUserMongoId ?? `unknown-${index}`,
                  label: row.name ?? (row.actorUserMongoId ? "Former member" : "System"),
                  ...row,
                }))}
              />
            ) : (
              <p className="mt-2 text-sm text-slate-600">No AI usage in the last six months.</p>
            )}
          </section>
        </div>

        <section aria-labelledby="billing-invoices" className={card}>
          <h2 id="billing-invoices" className="text-base font-bold text-[#20304b]">Invoices</h2>
          {detail.invoices === null ? (
            <p className="mt-2 text-sm text-slate-600">No Stripe customer: this organization has never checked out.</p>
          ) : !detail.invoices.available ? (
            <p className="mt-2 text-sm text-amber-800" role="status">Stripe couldn&apos;t be reached, so invoices can&apos;t be shown. Reload the page to try again.</p>
          ) : detail.invoices.items.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">No invoices yet.</p>
          ) : (
            <div className="mt-2 overflow-x-auto" role="region" aria-label="Latest invoices" tabIndex={0}>
              <table className="w-full min-w-[560px]">
                <caption className="sr-only">Latest invoices, newest first</caption>
                <thead>
                  <tr className="border-b border-slate-200">
                    <th scope="col" className={th}>Invoice</th>
                    <th scope="col" className={th}>Date</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={`${th} text-right`}>Total</th>
                    <th scope="col" className={`${th} text-right`}>Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.invoices.items.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-slate-100 last:border-0">
                      <th scope="row" className={`${td} text-left font-semibold`}>
                        <a href={invoice.dashboardUrl} target="_blank" rel="noreferrer noopener" className="text-[#008f96] underline-offset-2 hover:underline">
                          {invoice.number ?? "Invoice"}
                          <span className="sr-only">{invoice.number ? "" : ` of ${dateLabel(invoice.created)}`} (opens Stripe in a new tab)</span>
                        </a>
                      </th>
                      <td className={td}>{dateLabel(invoice.created)}</td>
                      <td className={td}>
                        <ContentBadge tone={invoice.status === "paid" ? "good" : invoice.status === "uncollectible" ? "danger" : invoice.status === "open" ? "warning" : "neutral"}>
                          {invoiceStatusLabel(invoice.status)}
                        </ContentBadge>
                      </td>
                      <td className={`${td} text-right`}>{centsLabel(invoice.totalCents, invoice.currency)}</td>
                      <td className={`${td} text-right`}>{centsLabel(invoice.amountPaidCents, invoice.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {detail.invoices?.available && detail.invoices.omitted > 0 ? (
            <p className="mt-2 text-sm text-amber-800">{countLabel(detail.invoices.omitted, "invoice")} couldn&apos;t be shown here. Open the customer in Stripe to see them all.</p>
          ) : null}
        </section>
        <p className="text-xs text-slate-500">
          Prices are list prices; Stripe&apos;s records are the books. As of {dateLabel(now.toISOString())}.
        </p>
      </div>
    </ContentCard>
  );
}
