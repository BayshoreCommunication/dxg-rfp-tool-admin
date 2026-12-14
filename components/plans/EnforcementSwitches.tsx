"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setEnforcementAction } from "@/app/actions/planCatalog";
import {
  ENFORCEMENT_GATES,
  ENFORCEMENT_LABELS,
  ENFORCE_REASON_MIN,
  FEATURE_LABELS,
  MODE_LABELS,
  REPORT_REASON_MIN,
  dateLabel,
  switchMissing,
  type EnforcementGate,
  type EnforcementSwitch,
  type PlanCatalog,
} from "@/lib/planCatalog";
import { card, input, label, primary, secondary, td, th } from "./styles";

/* The plan checks staff switch (subscriptions phase 2c). Every check starts "Report only": it runs,
   records each request it would have refused, and refuses nothing. "Enforced" refuses. A switch
   applies at once to every organization on every plan, so turning one on needs a reason of at
   least 10 characters and the check's name typed (switchMissing, lib/planCatalog.ts). */
export default function EnforcementSwitches({ switches, registry }: { switches: EnforcementSwitch[]; registry: PlanCatalog["registry"] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<EnforcementGate | null>(null);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [outcome, setOutcome] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [tried, setTried] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const rowButtons = useRef(new Map<EnforcementGate, HTMLButtonElement>());
  const byGate = new Map(switches.map((entry) => [entry.gate, entry]));

  const current = editing ? byGate.get(editing) : undefined;
  const target = current?.mode === "enforce" ? "report_only" : "enforce";
  const name = editing ? ENFORCEMENT_LABELS[editing].name : "";
  const missing = editing ? switchMissing({ target, reason, typed, name }) : null;
  // Lifetime proposal allowances have no switch (the proposals switch is for monthly ones).
  const always = [
    "Lifetime proposal allowances",
    ...registry.features.filter((entry) => entry.mode === "always").map((entry) => FEATURE_LABELS[entry.key] ?? entry.key),
  ];

  useEffect(() => {
    if (editing) headingRef.current?.focus();
  }, [editing]);

  const close = (returnTo: EnforcementGate | null) => {
    setEditing(null);
    setReason("");
    setTyped("");
    setTried(false);
    if (returnTo) requestAnimationFrame(() => rowButtons.current.get(returnTo)?.focus());
  };

  const submit = () => {
    if (!editing || pending) return;
    setTried(true);
    if (missing) return;
    const gate = editing;
    startTransition(async () => {
      const result = await setEnforcementAction(gate, { mode: target, reason: reason.trim() });
      if (!result.ok) {
        // After a refusal the confirmation is asked for again.
        setTyped("");
        setOutcome({ tone: "error", text: result.error });
        return;
      }
      setOutcome({ tone: "ok", text: `${ENFORCEMENT_LABELS[gate].name} is now ${MODE_LABELS[target].toLowerCase()}.` });
      close(gate);
      router.refresh();
    });
  };

  return (
    <section className={card} aria-labelledby="checks-heading">
      <h2 id="checks-heading" className="text-lg font-bold text-[#12213a]">Plan checks</h2>
      <p className="mt-1 text-sm text-slate-500">
        Report only: the check runs and records every request it would have refused, and refuses nothing.
        Enforced: requests the organization&apos;s plan doesn&apos;t allow are refused. A change applies at once to every
        organization on every plan, and is recorded with its reason.
      </p>
      {always.length > 0 && (
        <p className="mt-2 text-sm text-slate-500">Always enforced, with no switch: {always.join(", ")}.</p>
      )}
      <p role="status" aria-live="polite" className={outcome ? `mt-3 rounded-xl border px-4 py-3 text-sm ${outcome.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[#b8e7e5] bg-[#eefaf9] text-[#20304b]"}` : "sr-only"}>
        {outcome?.text ?? ""}
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr><th className={th}>Check</th><th className={th}>What it checks</th><th className={th}>Mode</th><th className={th}>Changed</th><th className={th}><span className="sr-only">Change</span></th></tr>
          </thead>
          <tbody>
            {ENFORCEMENT_GATES.map((gate) => {
              const entry = byGate.get(gate);
              const { name: checkName, checks } = ENFORCEMENT_LABELS[gate];
              return (
                <tr key={gate}>
                  <td className={`${td} font-semibold`}>{checkName}</td>
                  <td className={td}>{checks}</td>
                  <td className={td}>{entry ? MODE_LABELS[entry.mode] : "Not available"}</td>
                  <td className={td}>{entry?.updatedAt ? dateLabel(entry.updatedAt) : "—"}</td>
                  <td className={td}>
                    {entry && (
                      <button
                        type="button"
                        className={secondary}
                        ref={(node) => { if (node) rowButtons.current.set(gate, node); else rowButtons.current.delete(gate); }}
                        onClick={() => { close(null); setEditing(gate); }}
                        disabled={pending}
                      >
                        {entry.mode === "enforce" ? "Set to report only" : "Enforce"}<span className="sr-only"> {checkName}</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && current && (
        <div role="group" aria-labelledby="check-change-heading" className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 id="check-change-heading" ref={headingRef} tabIndex={-1} className="font-bold text-[#12213a] outline-none">
            {target === "enforce" ? `Enforce ${name}?` : `Set ${name} to report only?`}
          </h3>
          <p className="mt-1 text-sm text-[#20304b]">
            {target === "enforce"
              ? `${ENFORCEMENT_LABELS[editing].whenOn} This applies at once to every organization on every plan.`
              : "The check keeps running and recording, and refuses nothing. This applies at once to every organization."}
          </p>
          <label className={`${label} mt-3 block`} htmlFor="check-reason">Reason</label>
          <input id="check-reason" aria-describedby="check-reason-hint" className={input} value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
          <p id="check-reason-hint" className="mt-1 text-xs text-slate-500">
            {target === "enforce" ? ENFORCE_REASON_MIN : REPORT_REASON_MIN} to 500 characters, kept in the change history.
          </p>
          {target === "enforce" && (
            <>
              <label className={`${label} mt-3 block`} htmlFor="check-name">Type {name} to confirm</label>
              <input id="check-name" aria-describedby="check-name-hint" className={input} value={typed} autoComplete="off" onChange={(event) => setTyped(event.target.value)} />
              <p id="check-name-hint" className="mt-1 text-xs text-slate-500">Exactly as shown: {name}</p>
            </>
          )}
          {tried && missing && <p role="alert" className="mt-3 text-sm text-rose-700">{missing}</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" className={primary} onClick={submit} disabled={pending}>
              {pending ? "Saving…" : target === "enforce" ? `Enforce ${name}` : "Set to report only"}
            </button>
            <button type="button" className={secondary} onClick={() => close(editing)} disabled={pending}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
