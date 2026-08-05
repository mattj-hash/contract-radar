import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  Download,
  ExternalLink,
  FileCheck2,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { PursuitControl } from "@/components/pursuit-control";
import { RadarOpportunityRow } from "@/components/radar-opportunity-row";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getRadarOpportunities, getRadarOpportunity } from "@/lib/radar/data";
import {
  deadlineLabel,
  formatRadarAmount,
  formatRadarDate,
  laneDescriptions,
  laneLabels,
  laneTone,
  priorityTone,
  sourceLabels,
} from "@/lib/radar/presentation";

type OpportunityPageProps = {
  params: Promise<{ id: string }>;
};

export default async function OpportunityDetailPage({ params }: OpportunityPageProps) {
  const { id } = await params;
  const opportunity = await getRadarOpportunity(id);

  if (!opportunity) {
    return <EmptyState title="Opportunity not found" detail="The record may have left the current official feed or the source snapshot may need a refresh." />;
  }

  const related = (await getRadarOpportunities({ agency: opportunity.agency }))
    .filter((item) => item.id !== opportunity.id)
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <Link href="/opportunities" className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to pursuit queue
      </Link>

      <PageHeader
        title={opportunity.title}
        description={opportunity.recommendedAction}
        actions={
          <>
            <a href={opportunity.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50">
              Official source <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <a href={`/opportunities/${opportunity.id}/download?packet=outreach`} className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50">
              Outreach draft <Mail className="h-4 w-4" aria-hidden="true" />
            </a>
            <a href={`/opportunities/${opportunity.id}/download?packet=proposal`} className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground hover:bg-teal-800">
              Proposal skeleton <Download className="h-4 w-4" aria-hidden="true" />
            </a>
          </>
        }
      />

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.55fr)]">
        <Card>
          <div className="flex flex-wrap gap-2">
            <Badge tone={priorityTone(opportunity.priority)}>{opportunity.priority} priority</Badge>
            <Badge tone={laneTone(opportunity.lane)}>{laneLabels[opportunity.lane]}</Badge>
            <Badge tone={opportunity.confidence === "high" ? "good" : "warning"}>{opportunity.confidence} confidence</Badge>
            <Badge>{sourceLabels[opportunity.source]}</Badge>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Fact icon={<Building2 className="h-4 w-4" />} label="Agency" value={opportunity.agency} />
            <Fact icon={<CalendarDays className="h-4 w-4" />} label="Timing" value={deadlineLabel(opportunity)} detail={opportunity.dueAt ? `Due ${formatRadarDate(opportunity.dueAt)}` : undefined} />
            <Fact icon={<FileCheck2 className="h-4 w-4" />} label="PIN / EPIN" value={opportunity.pin ?? "Not published"} />
            <Fact label="Procurement method" value={opportunity.procurementMethod ?? "Not published"} />
            <Fact label="Published value" value={formatRadarAmount(opportunity.amount)} />
            <Fact label="Rules-based score" value={`${opportunity.score}/100`} />
            <Fact label="Named incumbent / awardee" value={opportunity.incumbentVendor ?? "Not published"} />
            <Fact label="Anticipated start" value={formatRadarDate(opportunity.anticipatedStartAt)} />
            <Fact label="Recommended target role" value={opportunity.recommendedTargetRole} />
          </div>
          <div className="mt-6 border-t border-border pt-5">
            <h2 className="text-sm font-semibold">Why it is in this lane</h2>
            <p className="mt-2 text-sm leading-6 text-muted">{laneDescriptions[opportunity.lane]}</p>
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Contact status</h2>
          </div>
          {opportunity.contact ? (
            <div className="mt-5">
              <Badge tone="good">Official notice contact</Badge>
              <div className="mt-3 font-semibold">{opportunity.contact.name ?? "Name not published"}</div>
              <div className="mt-1 text-sm text-muted">{opportunity.contact.email ?? "Email not published"}</div>
              <div className="mt-1 text-sm text-muted">{opportunity.contact.phone ?? "Phone not published"}</div>
              <p className="mt-4 border-t border-border pt-4 text-xs leading-5 text-muted">This contact came directly from the official notice. Confirm relevance before outreach.</p>
            </div>
          ) : (
            <div className="mt-5">
              <Badge tone="warning">Actual person unknown</Badge>
              <p className="mt-3 text-sm leading-6 text-muted">No individual contact was published. Use <strong className="font-medium text-foreground">[Name]</strong> until a real person is manually verified.</p>
              <div className="mt-4 border-t border-border pt-4">
                <div className="text-xs font-medium uppercase tracking-wide text-muted">Research target</div>
                <div className="mt-1 text-sm font-semibold">{opportunity.recommendedTargetRole}</div>
              </div>
            </div>
          )}
        </Card>
      </section>

      <Card>
        <h2 className="text-sm font-semibold">Official scope summary</h2>
        <p className="mt-3 max-w-5xl whitespace-pre-line text-sm leading-7 text-foreground">{opportunity.summary || "No scope narrative was published in the source feed."}</p>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
          {opportunity.evidence.matchedFoodKeywords.map((keyword) => <Badge key={keyword} tone="good">{keyword}</Badge>)}
          {opportunity.evidence.matchedContextKeywords.map((keyword) => <Badge key={keyword} tone="accent">{keyword}</Badge>)}
          {opportunity.evidence.matchedAdjacentKeywords.map((keyword) => <Badge key={keyword}>{keyword}</Badge>)}
        </div>
      </Card>

      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Published evidence</h2>
          </div>
          {opportunity.evidence.directEvidence.length ? (
            <ul className="mt-4 space-y-3">
              {opportunity.evidence.directEvidence.map((item) => <li key={item} className="border-l-2 border-emerald-500 pl-3 text-sm leading-6">{item}</li>)}
            </ul>
          ) : (
            <p className="mt-4 text-sm leading-6 text-muted">No additional direct fact beyond the official title and source summary is available.</p>
          )}
        </Card>
        <Card>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded-sm border border-amber-300 bg-amber-100" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Inferences to validate</h2>
          </div>
          {opportunity.evidence.inferences.length ? (
            <ul className="mt-4 space-y-3">
              {opportunity.evidence.inferences.map((item) => <li key={item} className="border-l-2 border-amber-400 pl-3 text-sm leading-6">{item}</li>)}
            </ul>
          ) : (
            <p className="mt-4 text-sm leading-6 text-muted">No food-service inference is needed; the official scope contains direct food terms.</p>
          )}
        </Card>
      </section>

      <Card>
        <div className="mb-5">
          <h2 className="text-sm font-semibold">Pursuit workspace</h2>
          <p className="mt-1 text-sm text-muted">Record the human decision, next action, verified contact, and relationship notes.</p>
        </div>
        <PursuitControl opportunityId={opportunity.id} />
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Source trail</h2>
            <p className="mt-1 text-sm text-muted">Published {formatRadarDate(opportunity.publishedAt)} by {sourceLabels[opportunity.source]}.</p>
          </div>
          <a href={opportunity.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline">
            Open official record <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
        {opportunity.documentUrls.length ? (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
            {opportunity.documentUrls.map((url, index) => (
              <a key={url} href={url} target="_blank" rel="noreferrer" className="rounded-md border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50">Document {index + 1}</a>
            ))}
          </div>
        ) : null}
      </Card>

      {related.length ? (
        <Card>
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">More from {opportunity.agency}</h2>
            <Link href={`/opportunities?agency=${encodeURIComponent(opportunity.agency)}`} className="text-sm font-medium text-accent hover:underline">See agency queue</Link>
          </div>
          {related.map((item) => <RadarOpportunityRow key={item.id} opportunity={item} showSummary={false} />)}
        </Card>
      ) : null}
    </div>
  );
}

function Fact({ icon, label, value, detail }: { icon?: React.ReactNode; label: string; value: string; detail?: string | undefined }) {
  return (
    <div className="min-w-0 border-t border-border pt-4">
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted">{icon}{label}</div>
      <div className="mt-1.5 break-words text-sm font-semibold text-foreground">{value}</div>
      {detail ? <div className="mt-1 text-xs text-muted">{detail}</div> : null}
    </div>
  );
}
