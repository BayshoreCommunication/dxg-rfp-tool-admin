import {
  accountPlanItem,
  accountPlanLabel,
  autoApproveLabel,
  companySsoLabel,
  countryLabel,
  domainStatusBadge,
  domainsLabel,
  formatAccountDate,
  lastPlanChangeLabel,
  lastSignInLabel,
  managerInvitesLabel,
  memberCountLabels,
  openTicketsLabel,
  organizationName,
  ownerContact,
  plainCount,
  proposalsStoredLabel,
  roleCountRows,
  standingBadge,
  teamCountLabels,
  twoFactorLabel,
  type BadgeTone,
  type OrganizationAccount as Account,
} from "@/lib/organizationAccount";
import { formatContentDate } from "@/lib/organizationContent/content";
import { organizationWritePath, organizationWritesFor } from "@/lib/organizationManagement/management";
import type { PlanOption } from "@/lib/organizationPlans";
import { Building2, Eye, ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import ChangePlanButton from "./ChangePlanButton";
import { focusRing, OrganizationSectionNav } from "./content/ContentChrome";
import { Features, PlanBadge, Usage } from "./OrganizationsDirectory";

type Props = {
  account: Account;
  /** The plan table from loadOrganizationPage: null leaves "Change plan" out. */
  plans?: PlanOption[] | null;
};

// Each pair is at least 4.5:1 on its own background in the light theme (worked out from the
// Tailwind palette, not measured in a browser); the dark theme's colours come from the token
// bridge in app/globals.css (amber has no entry there, so it carries its own dark class).
const TONES: Record<BadgeTone, string> = {
  good: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700 dark:text-amber-300",
  danger: "bg-rose-50 text-rose-700",
  neutral: "bg-slate-100 text-slate-600",
  info: "bg-cyan-50 text-cyan-900",
};

const Badge = ({ tone, children, title }: { tone: BadgeTone; children: ReactNode; title?: string }) => (
  <span
    title={title}
    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${TONES[tone]}`}
  >
    {children}
  </span>
);

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="min-w-0 rounded-2xl border border-[#dce5ee] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
    <h2 className="text-base font-bold tracking-[-0.01em] text-[#12213a]">{title}</h2>
    <dl className="mt-3 divide-y divide-slate-100">{children}</dl>
  </section>
);

const Row = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <div className="py-3 first:pt-0 last:pb-0">
    <dt className="text-xs font-semibold text-slate-500">{label}</dt>
    <dd className="mt-1 min-w-0 break-words text-sm font-semibold text-[#20304b]">{children}</dd>
    {hint ? <dd className="mt-1 text-xs leading-5 text-slate-500">{hint}</dd> : null}
  </div>
);

export default function OrganizationAccount({ account, plans }: Props) {
  const { organization, plan, counts, security } = account;
  const name = organizationName(organization.name);
  const standing = standingBadge(organization.standing);
  const owner = ownerContact(account.owner);
  const members = memberCountLabels(counts.members);
  const teams = teamCountLabels(counts.teams);
  const planItem = accountPlanItem(account);
  const lastChange = lastPlanChangeLabel(plan.lastChange);
  // Only a customer organization can be blocked: not RFPilot's own, and not one awaiting placement.
  // The rule is the management pages' own, so the link and the page it opens can't disagree.
  const canBlock = organizationWritesFor({ standing: organization.standing, blocked: organization.blocked ?? null }).includes("block");

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#b8e7e5] bg-[#dff5f4] text-[#007f86] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-cyan-800/80 dark:bg-cyan-950/70 dark:text-cyan-300">
            <Building2 className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600">
              Organization
            </p>
            <h1 className="break-words text-[26px] font-extrabold leading-tight tracking-[-0.035em] text-[#12213a] sm:text-[32px]">
              {name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {/* A blocked customer organization still has the "active" standing; showing
                  "Active" beside "Blocked" contradicted it, so only Blocked is shown then. */}
              {organization.blocked && organization.standing === "active" ? null : (
                <Badge tone={standing.tone} title={standing.description}>
                  {standing.label}
                </Badge>
              )}
              {plan.exempt ? <Badge tone="neutral">{accountPlanLabel(plan)}</Badge> : <PlanBadge plan={plan.plan} />}
              {organization.blocked ? <Badge tone="danger">Blocked</Badge> : null}
            </div>
            {organization.standing !== "active" ? (
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{standing.description}</p>
            ) : null}
          </div>
        </div>
        {plans && plans.length > 0 ? (
          <div className="shrink-0">
            <ChangePlanButton organization={planItem} plans={plans} />
          </div>
        ) : null}
      </header>

      {organization.blocked ? (
        <section
          aria-label="This organization is blocked"
          className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm leading-6 text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex min-w-0 items-start gap-3">
            <ShieldAlert className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <span className="block font-bold">
                {organization.blocked.at ? `Blocked since ${formatContentDate(organization.blocked.at)}` : "Blocked (the date is not recorded)"}
              </span>
              RFPilot staff blocked this organization. Its members can&apos;t sign in, and its vendor links, shared proposal pages and
              invitation links are closed. All of its data is kept, and staff can still view it and reactivate it.
            </span>
          </p>
          {/* The reactivate page reads the organization when it opens: never fetched ahead of the click. */}
          <Link
            href={organizationWritePath(organization.id, "unblock")}
            prefetch={false}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-rose-300 bg-white px-4 text-sm font-bold text-rose-800 transition hover:border-rose-500 ${focusRing}`}
          >
            Reactivate organization
          </Link>
        </section>
      ) : null}

      <aside
        aria-label="Viewing this organization's content"
        className="space-y-3 rounded-2xl border border-cyan-100 bg-cyan-50 px-5 py-4 text-sm leading-6 text-cyan-900"
      >
        <p className="flex items-start gap-3">
          <Eye className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            RFPilot staff can view this organization&apos;s content: its proposals, vendor responses, members, teams, templates and
            vendors. It is read-only: nothing can be edited or deleted here. Each view is recorded on the RFPilot side.
          </span>
        </p>
        {/* Each section is its own page and its own recorded read: never fetched ahead of the click. */}
        <OrganizationSectionNav organizationId={organization.id} />
      </aside>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Account">
          <Row label="Account contact (Owner)">
            <span className="block">{owner.name}</span>
            {owner.email ? <span className="block break-all font-medium text-slate-600">{owner.email}</span> : null}
          </Row>
          <Row label="Created">{formatAccountDate(organization.createdAt)}</Row>
          <Row label="Country">{countryLabel(organization.country)}</Row>
          <Row label="Slug">
            <span className="break-all">{organization.slug || "Not set"}</span>
          </Row>
        </Card>

        <Card title="Plan and usage">
          <Row label="Plan">{accountPlanLabel(plan)}</Row>
          <Row
            label="Proposals created"
            hint="Every proposal the organization has ever created. This is the number the plan limit uses."
          >
            <Usage organization={planItem} />
          </Row>
          <Row label="Features">
            <Features features={plan.features} />
          </Row>
          <Row label="Last plan change">
            <span className="block">{lastChange.line}</span>
            {lastChange.detail ? <span className="block font-medium text-slate-600">{lastChange.detail}</span> : null}
          </Row>
        </Card>

        <Card title="People">
          <Row label="Members">
            <span className="block tabular-nums">{members.active}</span>
            <span className="block tabular-nums">{members.deactivated}</span>
          </Row>
          <Row label="Active members by role" hint="A member with two roles is counted under each.">
            <ul className="space-y-1">
              {roleCountRows(counts.members.byRole).map((row) => (
                <li key={row.role} className="flex items-baseline justify-between gap-4">
                  <span className="font-medium text-slate-600">{row.label}</span>
                  <span className="tabular-nums">{plainCount(row.count)}</span>
                </li>
              ))}
            </ul>
          </Row>
          <Row label="Teams">
            <span className="block tabular-nums">{teams.active}</span>
            <span className="block tabular-nums">{teams.archived}</span>
          </Row>
        </Card>

        <Card title="Proposals and support">
          <Row label="Proposals stored" hint="Proposals the organization has now. Open Proposals above to view them.">
            <span className="tabular-nums">{proposalsStoredLabel(counts.proposals.total)}</span>
          </Row>
          <Row label="Support tickets">
            <span className="tabular-nums">{openTicketsLabel(counts.openSupportTickets)}</span>
          </Row>
        </Card>

        <Card title="Sign-in and security">
          <Row label="Two-factor authentication">{twoFactorLabel(security.requireTwoFactor)}</Row>
          <Row label="Company single sign-on">{companySsoLabel(security.companySso)}</Row>
          <Row label="Domains">
            {security.domains.length === 0 ? (
              domainsLabel(0)
            ) : (
              <ul className="space-y-1.5" aria-label={domainsLabel(security.domains.length)}>
                {security.domains.map((row) => {
                  const status = domainStatusBadge(row.status);
                  return (
                    <li key={row.domain} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="min-w-0 break-all">{row.domain}</span>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Row>
          <Row label="Auto-approve by domain">{autoApproveLabel(security.autoApproveDomain)}</Row>
          <Row label="Team Manager invitations">{managerInvitesLabel(security.allowManagerInvites)}</Row>
        </Card>

        <Card title="Activity">
          <Row label="Last sign-in" hint="The most recent sign-in by any member of the organization. It doesn't say who.">
            {lastSignInLabel(account.activity.lastSignInAt)}
          </Row>
        </Card>
      </div>

      {canBlock ? (
        <section aria-labelledby="danger-area" className="rounded-2xl border border-rose-200 bg-white p-5 sm:p-6">
          <h2 id="danger-area" className="text-base font-bold tracking-[-0.01em] text-rose-800">
            Danger area
          </h2>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-3xl text-sm leading-6 text-slate-600">
              Blocking ends every member&apos;s session and closes sign-in, vendor links, shared proposal pages and invitation links until
              the organization is reactivated. All of its data is kept. The next page explains it, asks for a reason and asks you to
              confirm.
            </p>
            <Link
              href={organizationWritePath(organization.id, "block")}
              prefetch={false}
              className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-rose-300 bg-white px-4 text-sm font-bold text-rose-700 transition hover:border-rose-500 hover:bg-rose-50 ${focusRing}`}
            >
              Block organization
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
