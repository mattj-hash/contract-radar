import Link from "next/link";
import { Activity, CalendarClock, Crosshair, Database, ShieldCheck, UsersRound } from "lucide-react";
import { Badge, ButtonLink, Card, EmptyState, KpiCard, PageHeader, SetupNotice } from "@/components/ui";
import { getDashboardData, getWorkflowMonitorData, type OpportunityListItem } from "@/lib/data/queries";
import { formatCurrency, formatDate, shortText, toTitleCase } from "@/lib/utils";

type BadgeTone = "neutral" | "good" | "warning" | "danger" | "accent";

export default async function DashboardPage() {
  const [data, workflow] = await Promise.all([getDashboardData(), getWorkflowMonitorData()]);
  const snapshotDate = data.snapshotGeneratedAt ? formatDate(data.snapshotGeneratedAt.slice(0, 10)) : null;
  const maxStageCount = Math.max(...data.captureStages.map((stage) => stage.count), 1);
  const maxTypeCount = Math.max(...data.opportunityTypes.map((type) => type.count), 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Capture command center"
        description="Early warning for NYC food-service subcontract paths, built only from Checkbook NYC contracts, visible subvendors, expiration windows, and user-entered manual contacts."
        actions={
          <>
            <ButtonLink href="/opportunities">Review pipeline</ButtonLink>
            {workflow.writable ? <ButtonLink href="/imports">Run import</ButtonLink> : null}
          </>
        }
      />
      {!data.hasSupabase ? <SetupNotice /> : null}

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.8fr)]">
        <Card className="border-zinc-900 bg-zinc-950 text-white shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-zinc-100">
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              Checkbook NYC only
            </span>
            <span className="rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-zinc-100">
              {data.dataMode === "snapshot" ? "Read-only snapshot" : "Supabase live workspace"}
            </span>
            {snapshotDate ? (
              <span className="rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-zinc-100">
                Snapshot {snapshotDate}
              </span>
            ) : null}
          </div>
          <div className="mt-7 max-w-3xl">
            <h2 className="text-3xl font-semibold tracking-normal">Find the prime before the rebid.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-300">
              Contract Radar ranks food, shelter, emergency, and residential service contracts by fit, timing,
              visible subvendor evidence, and manual-contact gaps so the operator can work the next best account.
            </p>
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-4">
            {data.highlights.map((highlight) => (
              <div key={highlight.label} className="border-t border-white/15 pt-4">
                <div className="text-3xl font-semibold text-white">{formatInteger(highlight.value)}</div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wide text-zinc-300">{highlight.label}</div>
                <p className="mt-2 text-xs leading-5 text-zinc-400">{highlight.detail}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 text-accent" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold">Evidence discipline</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                Outreach can name the prime, agency, contract purpose, amount, end date, and visible subvendors.
                Actual people stay unknown until a user adds a verified manual contact.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge tone="good">Evidence</Badge>
            <Badge tone="warning">Inference</Badge>
            <Badge tone="accent">Food Subcontract Likely</Badge>
            <Badge tone="danger">Expiring Soon</Badge>
            <Badge>Needs Manual Contact</Badge>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-5 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Future-dated opps</dt>
              <dd className="mt-1 text-2xl font-semibold">{formatInteger(data.futureOpportunities)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">Imported query</dt>
              <dd className="mt-1 text-sm leading-5 text-foreground">{data.importedQueryLabel ?? "Supabase workspace"}</dd>
            </div>
          </dl>
        </Card>
      </section>

      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Contracts imported" value={formatInteger(data.contractsImported)} detail="Normalized Checkbook records" />
        <KpiCard label="High-priority opportunities" value={formatInteger(data.highPriorityOpportunities)} detail="Score and timing weighted" />
        <KpiCard label="Expiring in 90 days" value={formatInteger(data.expiring90)} detail="Immediate action window" />
        <KpiCard label="Expiring in 180 days" value={formatInteger(data.expiring180)} detail="Capture planning window" />
        <KpiCard label="Needs contact research" value={formatInteger(data.needingContactResearch)} detail="No verified person yet" />
        <KpiCard label="Outreach drafts ready" value={formatInteger(data.outreachDraftsReady)} detail="Human approval required" />
      </div>

      <Card>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <Activity className="mt-0.5 h-5 w-5 text-accent" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold">Checkbook workflow</h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                {formatInteger(workflow.totals.stages)} real stages, {formatInteger(workflow.totals.blockedStages)} waiting on human input,
                {" "}
                {formatInteger(workflow.totals.failedStages)} failed or degraded, and {formatInteger(workflow.totals.draftsReady)} packets ready.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {workflow.services.slice(0, 5).map((service) => (
              <Badge key={service.id} tone={agentStatusTone(service.status)}>
                {service.name}: {toTitleCase(service.status)}
              </Badge>
            ))}
            <ButtonLink href="/workflow">Monitor pipeline</ButtonLink>
          </div>
        </div>
      </Card>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.8fr)]">
        <Card>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold">This week&apos;s capture queue</h2>
              <p className="mt-1 text-sm text-muted">Future or recently expired opportunities sorted by window, fit score, and contact gap.</p>
            </div>
            <Link href="/opportunities" className="text-sm font-medium text-accent hover:underline">
              View all
            </Link>
          </div>
          {data.commandQueue.length === 0 ? (
            <EmptyState title="No active queue yet" detail="Run an import and scoring pass to populate near-term capture targets." />
          ) : (
            <div className="divide-y divide-border">
              {data.commandQueue.map((opportunity, index) => (
                <QueueRow key={opportunity.id} opportunity={opportunity} rank={index + 1} />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Expiration radar</h2>
          </div>
          <div className="mt-5 space-y-4">
            {data.captureStages.map((stage) => (
              <div key={stage.stage}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium text-foreground">{stage.label}</div>
                    <div className="text-xs text-muted">{stage.description}</div>
                  </div>
                  <div className="font-semibold">{formatInteger(stage.count)}</div>
                </div>
                <div className="mt-2 h-2 rounded-full bg-zinc-100">
                  <div
                    className="h-2 rounded-full bg-accent"
                    style={{ width: barWidth(stage.count, maxStageCount) }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card>
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Opportunity mix</h2>
          </div>
          <div className="mt-5 space-y-4">
            {data.opportunityTypes.map((type) => (
              <div key={type.label}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{type.label}</span>
                  <span className="text-muted">{formatInteger(type.count)}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-zinc-100">
                  <div
                    className="h-2 rounded-full bg-amber-500"
                    style={{ width: barWidth(type.count, maxTypeCount) }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <UsersRound className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Agency heat</h2>
            </div>
            <Badge tone="neutral">By high-priority count</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-3 pr-4">Agency</th>
                  <th className="py-3 pr-4">High</th>
                  <th className="py-3 pr-4">Urgent</th>
                  <th className="py-3 pr-4">Opportunities</th>
                  <th className="py-3 pr-4">Current amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.topAgencies.map((agency) => (
                  <tr key={agency.agency}>
                    <td className="py-3 pr-4 font-medium">{agency.agency}</td>
                    <td className="py-3 pr-4">{formatInteger(agency.highPriority)}</td>
                    <td className="py-3 pr-4">{formatInteger(agency.urgent)}</td>
                    <td className="py-3 pr-4">{formatInteger(agency.opportunities)}</td>
                    <td className="py-3 pr-4">{formatCurrency(agency.currentAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold">Prime contractor concentration</h2>
            <Link href="/vendors" className="text-sm font-medium text-accent hover:underline">
              Vendor profiles
            </Link>
          </div>
          <div className="divide-y divide-border">
            {data.topPrimes.map((prime) => (
              <div key={prime.vendor} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div>
                  <div className="font-medium">{prime.vendor}</div>
                  <div className="mt-1 text-xs text-muted">
                    {formatInteger(prime.highPriority)} high priority, {formatInteger(prime.contactGaps)} need contacts
                  </div>
                </div>
                <div className="text-sm font-medium text-foreground">{formatCurrency(prime.currentAmount)}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold">Top scored opportunities</h2>
          <div className="mt-4 divide-y divide-border">
            {data.topOpportunities.slice(0, 6).map((opportunity) => (
              <div key={opportunity.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div>
                  <Link href={`/opportunities/${opportunity.id}`} className="font-medium text-foreground hover:underline">
                    {opportunity.opportunity_type}
                  </Link>
                  <div className="mt-1 text-xs text-muted">{shortText(opportunity.contract?.prime_vendor_name, 84)}</div>
                </div>
                <div className="flex flex-wrap gap-1 sm:justify-end">
                  <Badge tone={priorityTone(opportunity.priority)}>{opportunity.fit_score}</Badge>
                  <Badge tone={stageTone(opportunity.expiration_stage)}>{toTitleCase(opportunity.expiration_stage)}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}

function QueueRow({ opportunity, rank }: { opportunity: OpportunityListItem; rank: number }) {
  return (
    <article className="grid gap-4 py-4 lg:grid-cols-[44px_minmax(0,1fr)_190px] lg:items-start">
      <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-zinc-50 text-sm font-semibold">
        {rank}
      </div>
      <div>
        <div className="flex flex-wrap gap-1">
          <Badge tone={priorityTone(opportunity.priority)}>{toTitleCase(opportunity.priority)}</Badge>
          <Badge tone={stageTone(opportunity.expiration_stage)}>{toTitleCase(opportunity.expiration_stage)}</Badge>
          <Badge tone={isInference(opportunity) ? "warning" : "good"}>{isInference(opportunity) ? "Inference" : "Evidence"}</Badge>
          {opportunity.contactCount === 0 ? <Badge tone="warning">Needs Manual Contact</Badge> : null}
          {opportunity.contract?.includes_subvendors ? <Badge tone="accent">Has Subvendors</Badge> : null}
        </div>
        <Link href={`/opportunities/${opportunity.id}`} className="mt-3 block text-base font-semibold text-foreground hover:underline">
          {opportunity.opportunity_type}
        </Link>
        <p className="mt-2 text-sm leading-6 text-muted">{shortText(opportunity.contract?.purpose, 150)}</p>
        <dl className="mt-3 grid gap-2 text-xs text-muted md:grid-cols-3">
          <div>
            <dt className="font-medium text-foreground">Prime</dt>
            <dd>{opportunity.contract?.prime_vendor_name ?? "Unknown"}</dd>
          </div>
          <div>
            <dt className="font-medium text-foreground">Agency</dt>
            <dd>{opportunity.contract?.contracting_agency ?? "Unknown"}</dd>
          </div>
          <div>
            <dt className="font-medium text-foreground">Target role</dt>
            <dd>{opportunity.recommended_target_role ?? "Manual review"}</dd>
          </div>
        </dl>
      </div>
      <div className="rounded-md border border-border bg-zinc-50 p-3 text-sm">
        <div className="text-xs font-medium uppercase tracking-wide text-muted">Window</div>
        <div className="mt-1 font-semibold">{formatDays(opportunity.days_until_end)}</div>
        <div className="mt-2 text-xs text-muted">Ends {formatDate(opportunity.contract?.end_date)}</div>
        <div className="mt-3 text-xs font-medium text-foreground">{formatCurrency(opportunity.contract?.current_amount)}</div>
      </div>
    </article>
  );
}

function formatInteger(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatDays(daysUntilEnd: number | null) {
  if (daysUntilEnd == null) {
    return "Unknown end date";
  }

  if (daysUntilEnd < 0) {
    return `Ended ${formatInteger(Math.abs(daysUntilEnd))} days ago`;
  }

  if (daysUntilEnd === 0) {
    return "Ends today";
  }

  return `${formatInteger(daysUntilEnd)} days left`;
}

function barWidth(count: number, max: number) {
  if (count === 0) {
    return "0%";
  }

  return `${Math.max(6, Math.round((count / max) * 100))}%`;
}

function priorityTone(priority: string): BadgeTone {
  if (priority === "high") {
    return "danger";
  }

  if (priority === "medium") {
    return "warning";
  }

  return "neutral";
}

function stageTone(stage: string): BadgeTone {
  if (stage === "urgent" || stage === "expired_recently") {
    return "danger";
  }

  if (stage === "capture" || stage === "outreach") {
    return "warning";
  }

  if (stage === "warm_path" || stage === "research") {
    return "accent";
  }

  return "neutral";
}

function isInference(opportunity: OpportunityListItem) {
  return ["Likely Food Subcontract", "Prime Relationship Target"].includes(opportunity.opportunity_type);
}

function agentStatusTone(status: string): BadgeTone {
  if (status === "succeeded") {
    return "good";
  }
  if (status === "running") {
    return "accent";
  }
  if (status === "blocked") {
    return "warning";
  }
  if (status === "failed" || status === "degraded") {
    return "danger";
  }

  return "neutral";
}
