"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setGraceDaysAction } from "@/app/actions/planCatalog";
import { GRACE_DAYS_MAX, GRACE_REASON_MIN, graceMissing } from "@/lib/planCatalog";
import { card, input, label, primary, secondary } from "./styles";

const daysLabel = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;

/* Failed payments (subscriptions phase 3b, D7). How long an organization whose Stripe payment
   failed keeps its plan before it falls back to the free trial. One value for every organization;
   a change applies at once, including to organizations already in their grace period, so it needs
   a reason of at least 10 characters. */
export default function GracePeriod({ graceDays }: { graceDays: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [days, setDays] = useState(String(graceDays));
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [outcome, setOutcome] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const changeButton = useRef<HTMLButtonElement>(null);
  const missing = graceMissing({ days, reason, current: graceDays });

  useEffect(() => {
    if (editing) headingRef.current?.focus();
  }, [editing]);

  // The field starts from the value saved now, not the one the panel first had: after a save the
  // page refreshes without remounting, and an old number here would quietly undo it.
  const open = () => {
    setOutcome(null);
    setDays(String(graceDays));
    setReason("");
    setTried(false);
    setEditing(true);
  };
  const close = (focusBack: boolean) => {
    setEditing(false);
    setTried(false);
    if (focusBack) requestAnimationFrame(() => changeButton.current?.focus());
  };
  const errorOn = tried && missing ? (/reason/i.test(missing) ? "reason" : "days") : null;

  const submit = () => {
    if (pending) return;
    setTried(true);
    if (missing) return;
    const next = Number(days.trim());
    startTransition(async () => {
      const result = await setGraceDaysAction({ graceDays: next, reason: reason.trim() });
      if (!result.ok) {
        setOutcome({ tone: "error", text: result.error });
        return;
      }
      setOutcome({ tone: "ok", text: `The grace period is now ${daysLabel(result.data)}.` });
      close(true);
      router.refresh();
    });
  };

  return (
    <section className={card} aria-labelledby="grace-heading">
      <h2 id="grace-heading" className="text-lg font-bold text-[#12213a]">Failed payments</h2>
      <p className="mt-1 text-sm text-slate-500">
        When a Stripe payment fails, the organization keeps its plan for the grace period while Stripe retries the card.
        After it, the organization moves to the free trial until it pays; nothing is deleted, and paying restores the plan.
      </p>
      <p role="status" aria-live="polite" className={outcome ? `mt-3 rounded-xl border px-4 py-3 text-sm ${outcome.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[#b8e7e5] bg-[#eefaf9] text-[#20304b]"}` : "sr-only"}>
        {outcome?.text ?? ""}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-[#20304b]">
          Grace period: <span className="font-semibold">{daysLabel(graceDays)}</span>
        </p>
        {!editing && (
          // Not disabled while saving: focus returns here after a save (submit already ignores repeats).
          <button ref={changeButton} type="button" className={secondary} onClick={open}>
            Change<span className="sr-only"> the grace period</span>
          </button>
        )}
      </div>

      {editing && (
        <div role="group" aria-labelledby="grace-change-heading" className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 id="grace-change-heading" ref={headingRef} tabIndex={-1} className="font-bold text-[#12213a] outline-none">
            Change the grace period from {daysLabel(graceDays)}?
          </h3>
          <p className="mt-1 text-sm text-[#20304b]">
            This applies at once to every organization, including those whose payment has already failed: a shorter period
            can move some of them to the free trial within the hour.
          </p>
          <label className={`${label} mt-3 block`} htmlFor="grace-days">Days</label>
          <input
            id="grace-days"
            aria-describedby={errorOn === "days" ? "grace-days-hint grace-error" : "grace-days-hint"}
            aria-invalid={errorOn === "days"}
            className={input}
            inputMode="numeric"
            value={days}
            maxLength={2}
            onChange={(event) => setDays(event.target.value)}
          />
          <p id="grace-days-hint" className="mt-1 text-xs text-slate-500">0 to {GRACE_DAYS_MAX}. 0 ends the plan at the first failed payment.</p>
          <label className={`${label} mt-3 block`} htmlFor="grace-reason">Reason</label>
          <input id="grace-reason" aria-describedby={errorOn === "reason" ? "grace-reason-hint grace-error" : "grace-reason-hint"} aria-invalid={errorOn === "reason"} className={input} value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
          <p id="grace-reason-hint" className="mt-1 text-xs text-slate-500">{GRACE_REASON_MIN} to 500 characters, kept in the change history.</p>
          {tried && missing && <p id="grace-error" role="alert" className="mt-3 text-sm text-rose-700">{missing}</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" className={primary} onClick={submit} disabled={pending}>{pending ? "Saving…" : "Save grace period"}</button>
            <button type="button" className={secondary} onClick={() => close(true)} disabled={pending}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
