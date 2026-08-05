import Link from "next/link";
import { Activity, Database, FileCheck, Route } from "lucide-react";
import type { WorkflowDraftQueueItem, WorkflowStageTone, WorkflowStatus } from "@/lib/agents/contract-workflow";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getWorkflowMonitorData } from "@/lib/data/queries";
import { formatDate, shortText, toTitleCase } from "@/lib/utils";

type BadgeTone = "neutral" | "good" | "warning" | "danger" | "accent";

export default async function WorkflowPage() {
  const workflow = await getWorkflowMonitorData();
  const maxPipelineCount = Math.max(...workflow.pipeline.map((stage) => stage.count), 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checkbook workflow monitor"
        description="Truthful operating view of the Checkbook import, normalization, deterministic scoring, manual contact research, packet generation, and human review/export pipeline."
        actions={
          <>
            <Link href="/opportunities" className="inline-flex h-9 items-center rounded-md border border-border bg-white px-3 text-sm font-medium">
              Review opportunities
            </Link>
            <Link href="/imports" className="inline-flex h-9 items-center rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground">
              {workflow.writable ? "Run Checkbook import" : "View import history"}
            </Link>
          </>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <WorkflowStat label="Pipeline stages" value={workflow.totals.stages} detail={`${workflow.totals.healthyStages} healthy or idle`} />
        <WorkflowStat label="Manual gates" value={workflow.totals.blockedStages} detail={`${workflow.totals.contactGaps} contact gaps`} />
        <WorkflowStat label="Failed stages" value={workflow.totals.failedStages} detail="Includes degraded recorded runs" />
        <WorkflowStat label="Opportunities" value={workflow.totals.opportunities} detail={`${toTitleCase(workflow.dataMode)} data mode`} />
        <WorkflowStat label="Packets ready" value={workflow.totals.draftsReady} detail="Review, copy, or Markdown export" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(360px,0.8fr)]">
        <Card>
          <div className="mb-5 flex items-center gap-2">
            <Activity className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Deterministic services and human gates</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {workflow.services.map((service) => (
              <article key={service.id} className="rounded-md border border-border bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">{service.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-muted">{service.role}</p>
                  </div>
                  <Badge tone={statusTone(service.status)}>{statusLabel(service.status)}</Badge>
                </div>
                <p className="mt-4 text-sm leading-6 text-foreground">{service.currentTask}</p>
                <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-3 text-xs">
                  <Metric label="Runs" value={service.runCount.toString()} />
                  <Metric label="Failures" value={service.failureCount.toString()} />
                  <Metric label="Avg runtime" value={service.averageRuntimeMs == null ? "n/a" : `${Math.round(service.averageRuntimeMs / 1000)}s`} />
                </dl>
                {service.lastError ? <p className="mt-3 rounded-md bg-red-50 p-2 text-xs leading-5 text-red-800">{service.lastError}</p> : null}
              </article>
            ))}
          </div>
        </Card>

        <Card>
          <div className="mb-5 flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Allowed source</h2>
          </div>
          <div className="space-y-4">
            {workflow.sources.map((source) => (
              <div key={source.id} className="rounded-md border border-border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">{source.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-muted">{source.detail}</p>
                  </div>
                  <Badge tone={statusTone(source.status)}>{statusLabel(source.status)}</Badge>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <Metric label="Records" value={formatInteger(source.recordsFound)} />
                  <Metric label="Last scan" value={source.lastScanAt ? formatDate(source.lastScanAt.slice(0, 10)) : "Not run"} />
                </dl>
                <p className="mt-3 text-xs leading-5 text-muted">{source.requirement}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(360px,0.9fr)_minmax(0,1.1fr)]">
        <Card>
          <div className="mb-5 flex items-center gap-2">
            <Route className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Run timeline</h2>
          </div>
          <div className="space-y-3">
            {workflow.timeline.map((step, index) => (
              <div key={step.id} className="grid gap-3 rounded-md border border-border p-4 sm:grid-cols-[34px_minmax(0,1fr)]">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-zinc-100 text-sm font-semibold">{index + 1}</div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{step.label}</h3>
                    <Badge tone={statusTone(step.status)}>{statusLabel(step.status)}</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">{step.detail}</p>
                  <p className="mt-2 text-xs text-muted">{step.timestamp ? formatDate(step.timestamp.slice(0, 10)) : "No timestamp yet"}</p>
                  {step.errorMessage ? <p className="mt-2 rounded-md bg-red-50 p-2 text-xs text-red-800">{step.errorMessage}</p> : null}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold">Opportunity pipeline</h2>
          <div className="mt-5 space-y-4">
            {workflow.pipeline.map((stage) => (
              <div key={stage.id}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium text-foreground">{stage.label}</div>
                    <div className="text-xs text-muted">{stage.detail}</div>
                  </div>
                  <Badge tone={stageTone(stage.tone)}>{formatInteger(stage.count)}</Badge>
                </div>
                <div className="mt-2 h-2 rounded-full bg-zinc-100">
                  <div className={`h-2 rounded-full ${barColor(stage.tone)}`} style={{ width: barWidth(stage.count, maxPipelineCount) }} aria-hidden="true" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
        <Card>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <FileCheck className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Draft review queue</h2>
            </div>
            <Badge tone="warning">Human approval required</Badge>
          </div>
          {workflow.draftQueue.length === 0 ? (
            <EmptyState title="No review drafts yet" detail="Generate outreach or proposal packets from shortlisted opportunities." />
          ) : (
            <div className="divide-y divide-border">
              {workflow.draftQueue.map((draft) => (
                <DraftRow key={`${draft.packetType}-${draft.id}`} draft={draft} />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-sm font-semibold">Audit trail</h2>
          <div className="mt-4 space-y-3">
            {workflow.auditEvents.map((event) => (
              <div key={event.id} className="rounded-md border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-medium">{event.label}</div>
                  <Badge tone={statusTone(event.status)}>{statusLabel(event.status)}</Badge>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted">{event.detail}</p>
                <p className="mt-2 text-xs text-muted">{event.timestamp ? formatDate(event.timestamp.slice(0, 10)) : "Policy event"}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}

function WorkflowStat({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <Card className="min-h-28">
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-3 text-3xl font-semibold">{formatInteger(value)}</div>
      <div className="mt-2 text-xs text-muted">{detail}</div>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-medium text-muted">{label}</dt>
      <dd className="mt-1 text-foreground">{value}</dd>
    </div>
  );
}

function DraftRow({ draft }: { draft: WorkflowDraftQueueItem }) {
  return (
    <article className="grid gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-start">
      <div>
        <div className="flex flex-wrap gap-1">
          <Badge tone={draft.packetType === "proposal" ? "accent" : "neutral"}>{draft.packetType}</Badge>
          {draft.fitScore == null ? null : <Badge tone={draft.fitScore >= 80 ? "danger" : "warning"}>{draft.fitScore} fit</Badge>}
          <Badge tone="warning">Review first</Badge>
        </div>
        <Link href={draft.href} className="mt-3 block text-sm font-semibold text-foreground hover:underline">
          {draft.title}
        </Link>
        <p className="mt-2 text-sm leading-6 text-muted">{shortText(draft.suggestedResponse, 180)}</p>
        <p className="mt-2 text-xs leading-5 text-muted">{shortText(draft.eligibilityNotes, 180)}</p>
      </div>
      <dl className="rounded-md border border-border bg-zinc-50 p-3 text-xs">
        <Metric label="Agency" value={draft.agency} />
        <div className="mt-3">
          <Metric label="Prime" value={draft.prime} />
        </div>
        <div className="mt-3">
          <Metric label="Deadline" value={formatDate(draft.deadline)} />
        </div>
      </dl>
    </article>
  );
}

function statusTone(status: WorkflowStatus): BadgeTone {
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

function statusLabel(status: WorkflowStatus) {
  if (status === "degraded") {
    return "Degraded";
  }
  return toTitleCase(status);
}

function stageTone(tone: WorkflowStageTone): BadgeTone {
  return tone === "danger" || tone === "warning" || tone === "good" || tone === "accent" ? tone : "neutral";
}

function barColor(tone: WorkflowStageTone) {
  if (tone === "good") {
    return "bg-emerald-500";
  }
  if (tone === "warning") {
    return "bg-amber-500";
  }
  if (tone === "danger") {
    return "bg-red-500";
  }
  if (tone === "accent") {
    return "bg-teal-600";
  }
  return "bg-zinc-500";
}

function barWidth(count: number, max: number) {
  if (count === 0) {
    return "0%";
  }

  return `${Math.max(6, Math.round((count / max) * 100))}%`;
}

function formatInteger(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}
