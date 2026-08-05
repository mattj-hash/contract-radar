import Link from "next/link";
import { ArrowRight, Building2, CalendarDays } from "lucide-react";
import { Badge } from "@/components/ui";
import {
  compactText,
  deadlineLabel,
  formatRadarAmount,
  formatRadarDate,
  laneLabels,
  laneTone,
  priorityTone,
  sourceLabels,
} from "@/lib/radar/presentation";
import type { RadarOpportunity } from "@/lib/radar/types";

export function RadarOpportunityRow({ opportunity, showSummary = true }: { opportunity: RadarOpportunity; showSummary?: boolean }) {
  return (
    <article className="grid gap-4 border-t border-border py-5 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,1fr)_190px_40px] lg:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={priorityTone(opportunity.priority)}>{opportunity.priority}</Badge>
          <Badge tone={laneTone(opportunity.lane)}>{laneLabels[opportunity.lane]}</Badge>
          <Badge tone={opportunity.evidence.matchedFoodKeywords.length > 0 ? "good" : "warning"}>
            {opportunity.evidence.matchedFoodKeywords.length > 0 ? "Food evidence" : "Food inference"}
          </Badge>
          <Badge>{sourceLabels[opportunity.source]}</Badge>
        </div>
        <Link href={`/opportunities/${opportunity.id}`} className="mt-3 block text-base font-semibold leading-6 text-foreground hover:text-accent">
          {opportunity.title}
        </Link>
        {showSummary ? <p className="mt-1.5 text-sm leading-6 text-muted">{compactText(opportunity.summary, 220)}</p> : null}
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            {opportunity.agency}
          </span>
          <span>PIN {opportunity.pin ?? "not published"}</span>
          {opportunity.incumbentVendor ? <span>Prime: {opportunity.incumbentVendor}</span> : null}
        </div>
      </div>
      <div className="border-l-0 border-border text-sm lg:border-l lg:pl-5">
        <div className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <CalendarDays className="h-4 w-4 text-accent" aria-hidden="true" />
          {deadlineLabel(opportunity)}
        </div>
        <div className="mt-1.5 text-xs text-muted">
          {opportunity.dueAt ? `Due ${formatRadarDate(opportunity.dueAt)}` : formatRadarAmount(opportunity.amount)}
        </div>
        <div className="mt-2 text-xs font-medium text-foreground">Score {opportunity.score}/100</div>
      </div>
      <Link
        href={`/opportunities/${opportunity.id}`}
        aria-label={`Open ${opportunity.title}`}
        className="hidden h-9 w-9 items-center justify-center rounded-md border border-border bg-white text-muted hover:border-accent hover:text-accent lg:inline-flex"
      >
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </article>
  );
}
