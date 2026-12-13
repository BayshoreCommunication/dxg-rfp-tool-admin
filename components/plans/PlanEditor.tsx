"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  discardDraftAction,
  moveOrganizationsAction,
  previewDraftAction,
  publishDraftAction,
  saveDraftAction,
  updatePlanAction,
} from "@/app/actions/planCatalog";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/Toast";
import { countLabel } from "@/lib/plural";
import {
  currentOf,
  draftBody,
  draftOf,
  FEATURE_LABELS,
  formFrom,
  limitLabel,
  LIMIT_LABELS,
  priceLabel,
  type CatalogPlan,
  type DraftForm,
  type PlanCatalog,
  type PublishPreview,
} from "@/lib/planCatalog";
import { Badge } from "./PlanCatalogScreen";
import { card, danger, input, label, primary, secondary } from "./styles";

type Props = { plan: CatalogPlan; registry: PlanCatalog["registry"] };

const organizationsLabel = (count: number) => countLabel(count, "organization");
const sameForm = (a: DraftForm, b: DraftForm) =>
  JSON.stringify({ ...a, reason: "" }) === JSON.stringify({ ...b, reason: "" });
type Outcome = { tone: "ok" | "error"; text: string } | null;

export default function PlanEditor({ plan, registry }: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const current = currentOf(plan);
  const draft = draftOf(plan);
  const [settings, setSettings] = useState({ name: plan.name, visibility: plan.visibility, sortOrder: String(plan.sortOrder), retired: plan.retiredAt !== null, reason: "" });
  const [form, setFormState] = useState<DraftForm>(() => formFrom(registry, draft ?? current));
  const [preview, setPreview] = useState<PublishPreview | null>(null);
  // Any edit after a review makes that review stale: it described the saved draft.
  const setForm = (next: DraftForm) => {
    setFormState(next);
    setPreview(null);
  };
  // When the stored plan changes (this save, or another staff member's), the form starts again
  // from what is stored, so a later save never silently replaces a draft nobody here has seen.
  const signature = JSON.stringify(plan);
  const [seen, setSeen] = useState(signature);
  if (seen !== signature) {
    setSeen(signature);
    setFormState(formFrom(registry, draft ?? current));
    setPreview(null);
    setSettings({ name: plan.name, visibility: plan.visibility, sortOrder: String(plan.sortOrder), retired: plan.retiredAt !== null, reason: "" });
  }
  const savedForm = draft ? formFrom(registry, draft) : null;
  const unsaved = !savedForm || !sameForm(form, savedForm);
  const [publish, setPublish] = useState<{ mode: "at_renewal" | "now"; reason: string; confirmed: boolean; typedKey: string }>({ mode: "at_renewal", reason: "", confirmed: false, typedKey: "" });
  const [discardReason, setDiscardReason] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const [retireOpen, setRetireOpen] = useState(false);
  const [moveReason, setMoveReason] = useState("");
  const [moveTypedKey, setMoveTypedKey] = useState("");
  // The last outcome stays on the page, beside a toast that closes on its own.
  const [outcome, setOutcome] = useState<Outcome>(null);
  const olderVersions = current ? plan.versions.some((version) => version.status === "published" && version.version < current.version) : false;

  const run = <T,>(work: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done: (data: T) => void) =>
    startTransition(async () => {
      const result = await work();
      if (!result.ok) {
        toast.error(result.error);
        setOutcome({ tone: "error", text: result.error });
        return;
      }
      setOutcome(null);
      done(result.data);
      router.refresh();
    });
  const succeeded = (text: string) => {
    toast.success(text);
    setOutcome({ tone: "ok", text });
  };

  const saveDraft = () => {
    const body = draftBody(registry, form);
    if (!body.ok) {
      toast.error(body.error);
      setOutcome({ tone: "error", text: body.error });
      return;
    }
    run(() => saveDraftAction(plan.key, body.body), () => succeeded("Draft saved. Review it before publishing."));
  };

  const saveSettings = () =>
    run(() => updatePlanAction(plan.key, { ...settings, sortOrder: Number(settings.sortOrder) }), () => {
      succeeded(settings.retired && !plan.retiredAt ? "Plan retired." : "Plan settings saved.");
      setSettings({ ...settings, reason: "" });
      setRetireOpen(false);
    });

  return (
    <div className="space-y-6">
      <p role="status" aria-live="polite" className={outcome ? `rounded-xl border px-4 py-3 text-sm ${outcome.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[#b8e7e5] bg-[#eefaf9] text-[#20304b]"}` : "sr-only"}>
        {outcome?.text ?? ""}
      </p>
      <section className={card} aria-labelledby="settings-heading">
        <h2 id="settings-heading" className="text-lg font-bold text-[#12213a]">Plan settings</h2>
        <p className="mt-1 text-sm text-slate-500">
          Key <span className="font-mono">{plan.key}</span> never changes. A retired plan can&apos;t be given to another organization; organizations already on it keep it.
        </p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (settings.retired && !plan.retiredAt) setRetireOpen(true);
            else saveSettings();
          }}
        >
          <label className="block"><span className={label}>Name</span>
            <input className={input} value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} maxLength={80} required />
          </label>
          <label className="block"><span className={label}>Visibility</span>
            <select className={input} value={settings.visibility} onChange={(e) => setSettings({ ...settings, visibility: e.target.value === "public" ? "public" : "hidden" })}>
              <option value="hidden">Hidden</option>
              <option value="public">Public</option>
            </select>
          </label>
          <label className="block"><span className={label}>Order</span>
            <input className={input} type="number" min={0} max={10000} value={settings.sortOrder} onChange={(e) => setSettings({ ...settings, sortOrder: e.target.value })} />
          </label>
          <label className="flex items-center gap-2 pt-5 text-sm text-[#20304b]">
            <input type="checkbox" className="h-4 w-4 accent-[#00aeb5]" checked={settings.retired} onChange={(e) => setSettings({ ...settings, retired: e.target.checked })} />
            Retired
          </label>
          <label className="block"><span className={label}>Reason</span>
            <input className={input} value={settings.reason} onChange={(e) => setSettings({ ...settings, reason: e.target.value })} minLength={3} maxLength={500} required />
          </label>
          <div className="lg:col-start-5"><button type="submit" className={secondary} disabled={busy}>Save settings</button></div>
        </form>
        <ConfirmDialog
          open={retireOpen}
          title={`Retire ${plan.name}?`}
          message="Staff won't be able to give this plan to another organization. Organizations already on it keep it. You can bring it back later."
          confirmLabel="Retire plan"
          busy={busy}
          onConfirm={saveSettings}
          onCancel={() => setRetireOpen(false)}
        />
      </section>

      <section className={card} aria-labelledby="draft-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="draft-heading" className="text-lg font-bold text-[#12213a]">{draft ? `Draft version ${draft.version}` : "New draft"}</h2>
          {draft ? <Badge tone="amber">Draft</Badge> : null}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {draft ? "Saving changes this draft." : current ? `Starts from version ${current.version}. Saving creates the next version as a draft.` : "Saving creates version 1 as a draft."}
          {" "}Limits and features marked &quot;not enforced yet&quot; are recorded now and checked from a later release.
        </p>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <fieldset>
            <legend className={label}>Limits</legend>
            <div className="mt-2 space-y-2">
              {registry.limits.map(({ key, enforced }) => {
                const entry = form.limits[key] ?? { unlimited: false, value: "0" };
                return (
                  <div key={key} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-3 py-2">
                    <span className="w-32 text-sm font-semibold text-[#20304b]">{LIMIT_LABELS[key]?.label ?? key}</span>
                    <input
                      aria-label={`${LIMIT_LABELS[key]?.label ?? key} limit`}
                      className={`${input} mt-0 w-32`}
                      inputMode="numeric"
                      disabled={entry.unlimited}
                      value={entry.unlimited ? "" : entry.value}
                      onChange={(e) => setForm({ ...form, limits: { ...form.limits, [key]: { ...entry, value: e.target.value } } })}
                    />
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <input type="checkbox" className="h-4 w-4 accent-[#00aeb5]" checked={entry.unlimited}
                        onChange={(e) => setForm({ ...form, limits: { ...form.limits, [key]: { ...entry, unlimited: e.target.checked } } })} />
                      Unlimited
                    </label>
                    {!enforced ? <Badge tone="slate">Not enforced yet</Badge> : null}
                  </div>
                );
              })}
            </div>
            <label className="mt-3 block"><span className={label}>Allowance period</span>
              <select className={input} value={form.allowancePeriod} onChange={(e) => setForm({ ...form, allowancePeriod: e.target.value === "monthly" ? "monthly" : "lifetime" })}>
                <option value="lifetime">Lifetime (counts never reset)</option>
                <option value="monthly">Monthly (not enforced yet; can&apos;t be published)</option>
              </select>
            </label>
          </fieldset>
          <fieldset>
            <legend className={label}>Features</legend>
            <div className="mt-2 space-y-2">
              {registry.features.map(({ key, enforced }) => (
                <label key={key} className="flex items-center gap-2 rounded-xl border border-slate-100 px-3 py-2 text-sm text-[#20304b]">
                  <input type="checkbox" className="h-4 w-4 accent-[#00aeb5]" checked={form.features[key] === true}
                    onChange={(e) => setForm({ ...form, features: { ...form.features, [key]: e.target.checked } })} />
                  <span className="flex-1">{FEATURE_LABELS[key] ?? key}</span>
                  {!enforced ? <Badge tone="slate">Not enforced yet</Badge> : null}
                </label>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block"><span className={label}>Monthly price (USD)</span>
                <input className={input} inputMode="decimal" value={form.priceMonthly} onChange={(e) => setForm({ ...form, priceMonthly: e.target.value })} placeholder="Empty: no price" />
              </label>
              <label className="block"><span className={label}>Yearly price (USD)</span>
                <input className={input} inputMode="decimal" value={form.priceYearly} onChange={(e) => setForm({ ...form, priceYearly: e.target.value })} placeholder="Empty: no price" />
              </label>
            </div>
          </fieldset>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block"><span className={label}>Note (kept with the version)</span>
            <input className={input} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={500} />
          </label>
          <label className="block"><span className={label}>Reason for this change</span>
            <input className={input} value={form.reason} onChange={(e) => setFormState({ ...form, reason: e.target.value })} required minLength={3} maxLength={500} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={busy} onClick={saveDraft}>Save draft</button>
          {draft ? (
            <button type="button" className={secondary} disabled={busy || unsaved}
              onClick={() => run(() => previewDraftAction(plan.key), (data) => { setPreview(data); setPublish({ mode: "at_renewal", reason: "", confirmed: false, typedKey: "" }); })}>
              Review and publish
            </button>
          ) : null}
        </div>
        {draft && unsaved ? <p className="mt-2 text-xs text-amber-800">You have changes that aren&apos;t saved. Save the draft before reviewing it: the review shows the saved draft.</p> : null}
        {draft ? (
          <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
            <label className="block min-w-[240px] flex-1"><span className={label}>Reason to discard the draft</span>
              <input className={input} value={discardReason} onChange={(e) => setDiscardReason(e.target.value)} maxLength={500} />
            </label>
            <button type="button" className={danger} disabled={busy || discardReason.trim().length < 3} onClick={() => setDiscardOpen(true)}>
              Discard draft
            </button>
            <ConfirmDialog
              open={discardOpen}
              title={`Discard draft version ${draft.version}?`}
              message="The draft and its changes are deleted. This can't be undone. Published versions aren't affected."
              confirmLabel="Discard draft"
              busy={busy}
              onConfirm={() => run(() => discardDraftAction(plan.key, { reason: discardReason }), () => {
                succeeded("Draft discarded.");
                setDiscardReason("");
                setDiscardOpen(false);
                setForm(formFrom(registry, current));
              })}
              onCancel={() => setDiscardOpen(false)}
            />
          </div>
        ) : null}
      </section>

      {preview ? (
        <section className={`${card} border-[#b8e7e5]`} aria-labelledby="review-heading">
          <h2 id="review-heading" className="text-lg font-bold text-[#12213a]">Review version {preview.draftVersion}</h2>
          <ul className="mt-3 space-y-1.5 text-sm text-[#20304b]">
            <li>{preview.currentVersion ? `Replaces version ${preview.currentVersion} for new organizations.` : "The plan's first published version."}</li>
            <li>{organizationsLabel(preview.organizations.total)} on this plan now.</li>
            {preview.diff.limits.map((change) => (
              <li key={change.key}>
                {LIMIT_LABELS[change.key]?.label ?? change.key}: {limitLabel(change.key, change.from)} → {limitLabel(change.key, change.to)}
                {change.lowered ? <span className="font-semibold text-amber-800"> (lower)</span> : null}
              </li>
            ))}
            {preview.diff.featuresRemoved.length ? <li className="text-amber-800">Turned off: {preview.diff.featuresRemoved.map((key) => FEATURE_LABELS[key] ?? key).join(", ")}</li> : null}
            {preview.diff.featuresAdded.length ? <li>Turned on: {preview.diff.featuresAdded.map((key) => FEATURE_LABELS[key] ?? key).join(", ")}</li> : null}
            {preview.overLowered.map((entry) => (
              <li key={entry.key} className="text-amber-800">
                {entry.organizationsOver === null
                  ? `${LIMIT_LABELS[entry.key]?.label ?? entry.key}: not counted yet.`
                  : `${organizationsLabel(entry.organizationsOver)} already over the new ${LIMIT_LABELS[entry.key]?.label.toLowerCase() ?? entry.key} limit. They keep what they have and can't add more.`}
              </li>
            ))}
          </ul>
          {preview.publishable ? (
            <div className="mt-4 space-y-3">
              <fieldset>
                <legend className={label}>When do organizations already on this plan move?</legend>
                <label className="mt-2 flex items-start gap-2 text-sm text-[#20304b]">
                  <input type="radio" name="mode" className="mt-1 accent-[#00aeb5]" checked={publish.mode === "at_renewal"} onChange={() => setPublish({ ...publish, mode: "at_renewal", confirmed: false, typedKey: "" })} />
                  <span><b>At renewal</b> (recommended). They stay on the version they have; new organizations get this one.</span>
                </label>
                <label className="mt-2 flex items-start gap-2 text-sm text-[#20304b]">
                  <input type="radio" name="mode" className="mt-1 accent-[#00aeb5]" checked={publish.mode === "now"} onChange={() => setPublish({ ...publish, mode: "now", confirmed: false, typedKey: "" })} />
                  <span><b>Now.</b> {organizationsLabel(preview.organizations.total)} move to this version straight away.</span>
                </label>
              </fieldset>
              {publish.mode === "now" ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  <p className="font-bold">
                    {organizationsLabel(preview.organizations.total)} move to version {preview.draftVersion} as soon as you publish, including any held at renewal.
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    {preview.diff.limits.filter((change) => change.lowered).map((change) => (
                      <li key={change.key}>{LIMIT_LABELS[change.key]?.label ?? change.key} goes down to {limitLabel(change.key, change.to)}.</li>
                    ))}
                    {preview.diff.featuresRemoved.map((key) => <li key={key}>{FEATURE_LABELS[key] ?? key} turns off.</li>)}
                    {preview.overLowered.filter((entry) => entry.organizationsOver).map((entry) => (
                      <li key={`over-${entry.key}`}>{organizationsLabel(entry.organizationsOver ?? 0)} will be over the {LIMIT_LABELS[entry.key]?.label.toLowerCase() ?? entry.key} limit and can&apos;t add more.</li>
                    ))}
                  </ul>
                  <label className="mt-3 block"><span className={label}>Type the plan key, {plan.key}, to move them now</span>
                    <input className={input} value={publish.typedKey} onChange={(e) => setPublish({ ...publish, typedKey: e.target.value })} autoComplete="off" />
                  </label>
                </div>
              ) : null}
              <label className="block"><span className={label}>Reason for publishing</span>
                <input className={input} value={publish.reason} onChange={(e) => setPublish({ ...publish, reason: e.target.value })} required minLength={3} maxLength={500} />
              </label>
              <label className="flex items-center gap-2 text-sm text-[#20304b]">
                <input type="checkbox" className="h-4 w-4 accent-[#00aeb5]" checked={publish.confirmed} onChange={(e) => setPublish({ ...publish, confirmed: e.target.checked })} />
                I understand version {preview.draftVersion} can&apos;t be changed once it is published.
              </label>
              <button type="button" className={primary}
                disabled={busy || !publish.confirmed || publish.reason.trim().length < 3 || (publish.mode === "now" && publish.typedKey.trim() !== plan.key)}
                onClick={() => run(() => publishDraftAction(plan.key, { version: preview.draftVersion, mode: publish.mode, reason: publish.reason }), (data) => {
                  if (data.moved === null && publish.mode === "now") {
                    const text = `Version ${data.version} is published, but moving organizations to it failed. Some may still be on an older version. Use "Move organizations" below to finish.`;
                    toast.error(text);
                    setOutcome({ tone: "error", text });
                  } else {
                    succeeded(`Version ${data.version} published.${publish.mode === "now" ? ` ${organizationsLabel(data.moved ?? 0)} moved.` : ""}`);
                  }
                  setPreview(null);
                })}>
                {publish.mode === "now"
                  ? `Publish and move ${organizationsLabel(preview.organizations.total)} now`
                  : `Publish version ${preview.draftVersion}`}
              </button>
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Monthly allowances aren&apos;t enforced yet, so this version can&apos;t be published. Save it as lifetime, or keep it as a draft.
            </p>
          )}
        </section>
      ) : null}

      <section className={card} aria-labelledby="versions-heading">
        <h2 id="versions-heading" className="text-lg font-bold text-[#12213a]">Versions</h2>
        <ol className="mt-3 space-y-3">
          {plan.versions.map((version) => (
            <li key={version.version} className="rounded-xl border border-slate-100 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#20304b]">Version {version.version}</span>
                <Badge tone={version.status === "draft" ? "amber" : "cyan"}>{version.status === "draft" ? "Draft" : "Published"}</Badge>
                {version === current ? <Badge>Current</Badge> : null}
                <span className="text-slate-500">
                  {version.allowancePeriod === "monthly" ? "Monthly allowance" : "Lifetime allowance"} ·{" "}
                  {version.priceMonthlyCents === null ? "no monthly price" : `${priceLabel(version.priceMonthlyCents, version.currency)} a month`}
                </span>
              </div>
              <p className="mt-1 text-slate-600">
                {registry.limits.map(({ key }) => `${LIMIT_LABELS[key]?.label ?? key} ${limitLabel(key, version.limits[key])}`).join(" · ")}
              </p>
              <p className="text-slate-600">
                {registry.features.filter(({ key }) => version.features[key]).map(({ key }) => FEATURE_LABELS[key] ?? key).join(", ") || "No features"}
              </p>
              {version.note ? <p className="text-slate-500">{version.note}</p> : null}
            </li>
          ))}
        </ol>
        {current && olderVersions ? (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-[#20304b]">Move organizations to version {current.version} now</h3>
            <p className="text-sm text-amber-800">
              Every organization held on an older version of this plan moves to version {current.version} straight away, including those held until
              renewal. Version {current.version}&apos;s limits and features apply to them at once. This can&apos;t be undone from here.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className={label}>Reason</span>
                <input className={input} value={moveReason} onChange={(e) => setMoveReason(e.target.value)} required minLength={3} maxLength={500} />
              </label>
              <label className="block"><span className={label}>Type the plan key, {plan.key}, to confirm</span>
                <input className={input} value={moveTypedKey} onChange={(e) => setMoveTypedKey(e.target.value)} autoComplete="off" />
              </label>
            </div>
            <button type="button" className={danger} disabled={busy || moveReason.trim().length < 3 || moveTypedKey.trim() !== plan.key}
              onClick={() => run(() => moveOrganizationsAction(plan.key, { reason: moveReason }), (data) => {
                succeeded(`${organizationsLabel(data.moved)} moved to version ${data.version}.`);
                setMoveReason("");
                setMoveTypedKey("");
              })}>
              Move organizations now
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
