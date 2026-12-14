"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addCreditRuleAction, addModelPriceAction, createPlanAction } from "@/app/actions/planCatalog";
import { toast } from "@/components/ui/Toast";
import {
  CHANGE_LABELS,
  CREDIT_FEATURE_LABELS,
  CREDIT_FEATURES,
  dateLabel,
  localToIso,
  currentOf,
  draftOf,
  limitLabel,
  LIMIT_LABELS,
  type CatalogChange,
  type PlanCatalog,
} from "@/lib/planCatalog";
import EnforcementSwitches from "./EnforcementSwitches";
import GracePeriod from "./GracePeriod";
import { card, input, label, primary, secondary, td, th } from "./styles";

const when = dateLabel;

/** `graceDays` is null when this server has no billing yet (the panel is left out); `graceError`
    says it couldn't be read, which is not the same. */
export default function PlanCatalogScreen({ catalog, history, graceDays = null, graceError = null }: {
  catalog: PlanCatalog; history: CatalogChange[] | null; graceDays?: number | null; graceError?: string | null;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [creating, setCreating] = useState(false);
  const [plan, setPlan] = useState({ key: "", name: "", visibility: "hidden", sortOrder: "100", reason: "" });
  const [rule, setRule] = useState<{ feature: string; unit: string; credits: string; reserveCredits: string; effectiveFrom: string; note: string; reason: string }>({ feature: CREDIT_FEATURES[0], unit: "run", credits: "", reserveCredits: "0", effectiveFrom: "", note: "", reason: "" });
  const [price, setPrice] = useState({ model: "", inputMicrosPerMillion: "", outputMicrosPerMillion: "", effectiveFrom: "", reason: "" });

  const [outcome, setOutcome] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const submit = (run: () => Promise<{ ok: boolean; error?: string }>, done: string, reset: () => void) =>
    startTransition(async () => {
      const result = await run();
      if (!result.ok) {
        const text = result.error ?? "The change may or may not have been saved. Reload the page to check before trying again.";
        toast.error(text);
        setOutcome({ tone: "error", text });
        return;
      }
      toast.success(done);
      setOutcome({ tone: "ok", text: done });
      reset();
      router.refresh();
    });

  /** The start date as UTC, converted here in the browser's own time zone. */
  const fromOrRefuse = (local: string): string | null => {
    const iso = localToIso(local);
    if (iso === null) {
      const text = "Enter the start date and time again.";
      toast.error(text);
      setOutcome({ tone: "error", text });
    }
    return iso;
  };

  return (
    <div className="space-y-6">
      <p role="status" aria-live="polite" className={outcome ? `rounded-xl border px-4 py-3 text-sm ${outcome.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[#b8e7e5] bg-[#eefaf9] text-[#20304b]"}` : "sr-only"}>
        {outcome?.text ?? ""}
      </p>
      <section className={card} aria-labelledby="plans-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="plans-heading" className="text-lg font-bold text-[#12213a]">Plans</h2>
          <button type="button" className={secondary} onClick={() => setCreating((open) => !open)} aria-expanded={creating}>
            {creating ? "Close" : "New plan"}
          </button>
        </div>
        {creating ? (
          <form
            className="mt-4 grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5"
            onSubmit={(event) => {
              event.preventDefault();
              submit(() => createPlanAction({ ...plan, sortOrder: Number(plan.sortOrder) }), "Plan created. Save its first draft next.", () => {
                setPlan({ key: "", name: "", visibility: "hidden", sortOrder: "100", reason: "" });
                setCreating(false);
              });
            }}
          >
            <label className="block"><span className={label}>Key</span>
              <input className={input} value={plan.key} onChange={(e) => setPlan({ ...plan, key: e.target.value })} placeholder="starter" required pattern="[a-z][a-z0-9_]{1,39}" />
            </label>
            <label className="block"><span className={label}>Name</span>
              <input className={input} value={plan.name} onChange={(e) => setPlan({ ...plan, name: e.target.value })} maxLength={80} required />
            </label>
            <label className="block"><span className={label}>Visibility</span>
              <select className={input} value={plan.visibility} onChange={(e) => setPlan({ ...plan, visibility: e.target.value })}>
                <option value="hidden">Hidden</option>
                <option value="public">Public</option>
              </select>
            </label>
            <label className="block"><span className={label}>Order</span>
              <input className={input} type="number" min={0} max={10000} value={plan.sortOrder} onChange={(e) => setPlan({ ...plan, sortOrder: e.target.value })} />
            </label>
            <label className="block"><span className={label}>Reason</span>
              <input className={input} value={plan.reason} onChange={(e) => setPlan({ ...plan, reason: e.target.value })} minLength={3} maxLength={500} required />
            </label>
            <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">A key can never change or be reused. A new plan starts with no version; nobody can be put on it until a version is published.</p>
            <button type="submit" className={primary} disabled={busy}>Create plan</button>
          </form>
        ) : null}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead><tr className="border-b border-slate-100">
              <th className={th}>Plan</th><th className={th}>Current version</th><th className={th}>Limits</th><th className={th}>Status</th>
            </tr></thead>
            <tbody>
              {catalog.plans.map((entry) => {
                const current = currentOf(entry);
                const draft = draftOf(entry);
                return (
                  <tr key={entry.key} className="border-b border-slate-50">
                    <td className={td}>
                      <Link href={`/plans/${entry.key}`} prefetch={false} className="font-bold text-[#008f96] hover:underline">{entry.name}</Link>
                      <span className="block font-mono text-xs text-slate-500">{entry.key}</span>
                    </td>
                    <td className={td}>{current ? `v${current.version} · ${current.allowancePeriod}` : "None published"}</td>
                    <td className={td}>
                      {current ? catalog.registry.limits.map(({ key }) => (
                        <span key={key} className="block text-xs">{LIMIT_LABELS[key]?.label ?? key}: {limitLabel(key, current.limits[key])}</span>
                      )) : "—"}
                    </td>
                    <td className={td}>
                      <span className="flex flex-wrap gap-1.5">
                        <Badge>{entry.visibility === "public" ? "Public" : "Hidden"}</Badge>
                        {draft ? <Badge tone="amber">Draft v{draft.version}</Badge> : null}
                        {entry.retiredAt ? <Badge tone="slate">Retired</Badge> : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <EnforcementSwitches switches={catalog.enforcement} registry={catalog.registry} />

      {graceDays !== null && <GracePeriod graceDays={graceDays} />}
      {graceError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          The grace period after a failed payment couldn&apos;t be loaded. Reload the page to try again.
        </p>
      )}

      <section className={card} aria-labelledby="rates-heading">
        <h2 id="rates-heading" className="text-lg font-bold text-[#12213a]">Credit rates</h2>
        <p className="mt-1 text-sm text-slate-500">What each AI feature costs in credits. A new rate applies from its date on; usage already recorded keeps the rate it was priced at.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead><tr className="border-b border-slate-100">
              <th className={th}>Feature</th><th className={th}>Credits</th><th className={th}>Held per call</th><th className={th}>From</th>
            </tr></thead>
            <tbody>
              {catalog.creditRules.map((entry) => (
                <tr key={entry.id} className="border-b border-slate-50">
                  <td className={td}>{CREDIT_FEATURE_LABELS[entry.feature] ?? entry.feature}</td>
                  <td className={td}>{entry.credits} per {entry.unit === "run" ? "run" : "1,000 tokens"}</td>
                  <td className={td}>{entry.reserveCredits}</td>
                  <td className={td}>{when(entry.effectiveFrom)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form
          className="mt-4 grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const effectiveFrom = fromOrRefuse(rule.effectiveFrom);
            if (effectiveFrom === null) return;
            submit(() => addCreditRuleAction({ ...rule, effectiveFrom, credits: Number(rule.credits), reserveCredits: Number(rule.reserveCredits) }), "Credit rate added.", () =>
              setRule({ ...rule, credits: "", note: "", reason: "" }));
          }}
        >
          <label className="block"><span className={label}>Feature</span>
            <select className={input} value={rule.feature} onChange={(e) => setRule({ ...rule, feature: e.target.value })}>
              {CREDIT_FEATURES.map((feature) => <option key={feature} value={feature}>{CREDIT_FEATURE_LABELS[feature]}</option>)}
            </select>
          </label>
          <label className="block"><span className={label}>Per</span>
            <select className={input} value={rule.unit} onChange={(e) => setRule({ ...rule, unit: e.target.value })}>
              <option value="run">Run</option>
              <option value="thousand_tokens">1,000 tokens</option>
            </select>
          </label>
          <label className="block"><span className={label}>Credits</span>
            <input className={input} type="number" min={0} step="0.001" value={rule.credits} onChange={(e) => setRule({ ...rule, credits: e.target.value })} required />
          </label>
          <label className="block"><span className={label}>Held per call</span>
            <input className={input} type="number" min={0} step={1} value={rule.reserveCredits} onChange={(e) => setRule({ ...rule, reserveCredits: e.target.value })} />
          </label>
          <label className="block"><span className={label}>From, your local time (empty: now)</span>
            <input className={input} type="datetime-local" value={rule.effectiveFrom} onChange={(e) => setRule({ ...rule, effectiveFrom: e.target.value })} />
          </label>
          <label className="block sm:col-span-2"><span className={label}>Reason</span>
            <input className={input} value={rule.reason} onChange={(e) => setRule({ ...rule, reason: e.target.value })} minLength={3} maxLength={500} required />
          </label>
          <div className="flex items-end"><button type="submit" className={primary} disabled={busy}>Add rate</button></div>
        </form>
      </section>

      <section className={card} aria-labelledby="prices-heading">
        <h2 id="prices-heading" className="text-lg font-bold text-[#12213a]">Model prices</h2>
        <p className="mt-1 text-sm text-slate-500">What the provider charges RFPilot, in micro-dollars per million tokens. Staff only; customers never see it.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead><tr className="border-b border-slate-100">
              <th className={th}>Model</th><th className={th}>Input</th><th className={th}>Output</th><th className={th}>From</th>
            </tr></thead>
            <tbody>
              {catalog.modelPrices.map((entry) => (
                <tr key={entry.id} className="border-b border-slate-50">
                  <td className={td}><span className="font-mono text-xs">{entry.provider} · {entry.model}</span></td>
                  <td className={td}>{entry.inputMicrosPerMillion.toLocaleString("en-US")}</td>
                  <td className={td}>{entry.outputMicrosPerMillion.toLocaleString("en-US")}</td>
                  <td className={td}>{when(entry.effectiveFrom)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form
          className="mt-4 grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            const effectiveFrom = fromOrRefuse(price.effectiveFrom);
            if (effectiveFrom === null) return;
            submit(() => addModelPriceAction({
              ...price, effectiveFrom, inputMicrosPerMillion: Number(price.inputMicrosPerMillion), outputMicrosPerMillion: Number(price.outputMicrosPerMillion),
            }), "Model price added.", () => setPrice({ model: "", inputMicrosPerMillion: "", outputMicrosPerMillion: "", effectiveFrom: "", reason: "" }));
          }}
        >
          <label className="block"><span className={label}>OpenAI model</span>
            <input className={input} value={price.model} onChange={(e) => setPrice({ ...price, model: e.target.value })} required maxLength={200} />
          </label>
          <label className="block"><span className={label}>Input</span>
            <input className={input} type="number" min={0} step={1} value={price.inputMicrosPerMillion} onChange={(e) => setPrice({ ...price, inputMicrosPerMillion: e.target.value })} required />
          </label>
          <label className="block"><span className={label}>Output</span>
            <input className={input} type="number" min={0} step={1} value={price.outputMicrosPerMillion} onChange={(e) => setPrice({ ...price, outputMicrosPerMillion: e.target.value })} required />
          </label>
          <label className="block"><span className={label}>From, your local time (empty: now)</span>
            <input className={input} type="datetime-local" value={price.effectiveFrom} onChange={(e) => setPrice({ ...price, effectiveFrom: e.target.value })} />
          </label>
          <label className="block"><span className={label}>Reason</span>
            <input className={input} value={price.reason} onChange={(e) => setPrice({ ...price, reason: e.target.value })} minLength={3} maxLength={500} required />
          </label>
          <div className="flex items-end lg:col-start-5"><button type="submit" className={primary} disabled={busy}>Add price</button></div>
        </form>
      </section>

      <section className={card} aria-labelledby="history-heading">
        <h2 id="history-heading" className="text-lg font-bold text-[#12213a]">Change history</h2>
        {history === null ? (
          <p className="mt-2 text-sm text-rose-700">The change history couldn&apos;t be loaded.</p>
        ) : history.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No changes yet.</p>
        ) : (
          <ol className="mt-3 divide-y divide-slate-100">
            {history.map((change) => (
              <li key={change.id} className="py-2 text-sm">
                <span className="font-bold text-[#20304b]">{CHANGE_LABELS[change.action] ?? "Other change"}</span>
                {change.planKey ? <span className="font-mono text-xs text-slate-500"> · {change.planKey}{change.planVersion ? ` v${change.planVersion}` : ""}</span> : null}
                <span className="text-slate-500"> · {when(change.createdAt)}</span>
                <span className="block text-slate-600">{change.reason}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export function Badge({ children, tone = "cyan" }: { children: React.ReactNode; tone?: "cyan" | "amber" | "slate" }) {
  const tones = {
    cyan: "bg-[#dff5f4] text-[#007f86]",
    amber: "bg-amber-50 text-amber-800",
    slate: "bg-slate-100 text-slate-600",
  };
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.045em] ${tones[tone]}`}>{children}</span>;
}
