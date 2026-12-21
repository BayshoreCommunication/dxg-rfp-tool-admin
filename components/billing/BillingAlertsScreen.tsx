import Link from "next/link";
import { countLabel } from "@/lib/plural";
import { dayLabel, monthLabel } from "@/lib/billing/overview";
import { ALERT_HEADINGS, ALERT_KINDS, dollarsLabel, planLabel, spikeRatioLabel, type AlertKind, type BillingAlert, type BillingAlerts } from "@/lib/billing/alerts";
import { card, label } from "@/components/plans/styles";

/* Subscriptions phase 5e: billing alerts for RFPilot staff. Read-only: nothing here changes,
   sends or dismisses anything. Each organization links to its Usage and billing tab, which records
   each view: never prefetched. */

const muted = "text-sm text-slate-500";

const timeLabel = (iso: string) => {
  const date = new Date(iso);
  return `${dayLabel(iso)}, ${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")} UTC`;
};

function OrganizationLink({ id, name }: { id: string; name: string | null }) {
  return (
    <Link href={`/organizations/${id}/billing`} prefetch={false} className="break-words font-semibold text-[#008f96] underline-offset-2 hover:underline">
      {name ?? `Organization ${id.slice(0, 6)}…${id.slice(-4)}`}
      <span className="sr-only">: usage and billing</span>
    </Link>
  );
}

function detailOf(alert: BillingAlert, alerts: BillingAlerts): string {
  switch (alert.kind) {
    case "usage_spike":
      return `${countLabel(alert.credits, "AI credit")} on ${dayLabel(`${alert.day}T00:00:00Z`)} (UTC), ${spikeRatioLabel(alert.credits, alert.baselineCredits, alerts.thresholds.baselineDays)}.`;
    case "ai_cost_over_revenue": {
      const cost = `${alert.costComplete ? "" : "at least "}${dollarsLabel(alert.costMicros)}`;
      const price = alert.revenueMonthlyCents === null ? null : dollarsLabel(alert.revenueMonthlyCents * 10_000);
      const pays = price === null
        ? "it pays nothing"
        : `it pays ${price} a month at list price${alert.interval === "year" ? " (its yearly price over 12)" : ""}`;
      return `AI cost ${cost} in ${monthLabel(alert.month)} so far; ${pays}.${alert.costComplete ? "" : " A model it used had no price, so the cost is a lower bound."}`;
    }
    case "webhook_stuck":
      return `${countLabel(alert.count, "webhook")} received but never applied, the oldest at ${timeLabel(alert.oldestReceivedAt)}. Stripe retries for up to 3 days; check the API logs if this stays.`;
    case "reconciliation_change":
      return `${timeLabel(alert.at)}: from ${planLabel(alert.fromPlan, alert.fromPlanName)} to ${planLabel(alert.toPlan, alert.toPlanName)}. The nightly check found Stripe and RFPilot disagreed: no webhook had applied this change.`;
  }
}

function Section({ kind, alerts }: { kind: AlertKind; alerts: BillingAlerts }) {
  const rows = alerts.alerts.filter((alert) => alert.kind === kind);
  const id = `alerts-${kind}`;
  return (
    <section aria-labelledby={id} className={card}>
      <h2 id={id} className="text-base font-bold text-[#20304b]">
        {ALERT_HEADINGS[kind]} <span className="font-semibold text-slate-500">({rows.length.toLocaleString("en-US")})</span>
      </h2>
      {kind === "reconciliation_change" && alerts.reconciliations.truncated ? (
        <p className="mt-2 text-sm text-amber-800">Showing the latest {countLabel(alerts.reconciliations.limit, "change")}; there were more.</p>
      ) : null}
      {rows.length === 0 ? (
        <p className={`mt-2 ${muted}`}>None.</p>
      ) : (
        <ul role="list" className="mt-3 divide-y divide-slate-100">
          {rows.map((alert, index) => (
            <li key={`${alert.organizationId}-${index}`} className="py-3 text-sm">
              <OrganizationLink id={alert.organizationId} name={alert.name} />
              <p className="mt-1 break-words text-slate-700">{detailOf(alert, alerts)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function BillingAlertsScreen({ alerts }: { alerts: BillingAlerts }) {
  const { thresholds, organizations } = alerts;
  const total = alerts.alerts.length;
  return (
    <div className="space-y-6">
      <section aria-labelledby="alerts-summary" className={card}>
        <h2 id="alerts-summary" className={label}>Summary</h2>
        <p className="mt-2 text-2xl font-extrabold tracking-tight text-[#20304b]">{total === 0 ? "No alerts" : countLabel(total, "alert")}</p>
        <p className={`mt-1 ${muted}`}>
          As of {timeLabel(alerts.asOf)}; {countLabel(organizations.checked, "organization")} checked. AI usage is unusual on yesterday or today
          (UTC) when it reaches at least {thresholds.spikeMultiple}× the organization&apos;s daily average over the {thresholds.baselineDays} days
          before yesterday, and at least {countLabel(thresholds.spikeMinCredits, "AI credit")}. An organization that pays nothing is listed once
          its AI costs more than {dollarsLabel(thresholds.freeCostLimitMicros)} in a month. Webhooks count as stuck{" "}
          {thresholds.webhookStuckMinutes} minutes after they arrive; webhooks and the nightly check&apos;s plan changes cover the last{" "}
          {thresholds.baselineDays} days.
        </p>
        {organizations.truncated ? (
          <p className="mt-2 text-sm text-amber-800">Only the first {countLabel(organizations.checked, "organization")} were checked; there are more.</p>
        ) : null}
        {organizations.failed > 0 ? (
          <p className="mt-2 text-sm text-amber-800">{countLabel(organizations.failed, "organization")} couldn&apos;t be checked, so their alerts may be missing.</p>
        ) : null}
        {alerts.costNotCompared > 0 ? (
          <p className="mt-2 text-sm text-slate-600">
            {countLabel(alerts.costNotCompared, "paying organization")} had AI cost this month but no US dollar list price to compare it with.
          </p>
        ) : null}
        {alerts.omitted > 0 ? <p className="mt-2 text-sm text-amber-800">{countLabel(alerts.omitted, "alert")} couldn&apos;t be shown.</p> : null}
      </section>
      {ALERT_KINDS.map((kind) => (
        <Section key={kind} kind={kind} alerts={alerts} />
      ))}
      <p className={muted}>
        Only plan changes the nightly check made are listed: a status it corrected without changing the plan isn&apos;t recorded. Webhooks Stripe
        sent that RFPilot couldn&apos;t match to an organization are only in the API logs.
      </p>
    </div>
  );
}
