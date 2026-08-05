import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  Crosshair,
  DatabaseZap,
  Handshake,
  Radio,
} from "lucide-react";
import { RadarOpportunityRow } from "@/components/radar-opportunity-row";
import { Badge, ButtonLink, Card, EmptyState, KpiCard, PageHeader } from "@/components/ui";
import { getRadarSummary } from "@/lib/radar/data";
import {
  formatRadarAmount,
  formatRadarCount,
  formatRadarDate,
} from "@/lib/radar/presentation";

export default async function DashboardPage() {
  const radar = await getRadarSummary();

  return (
    <div className="space-y-7">
      <PageHeader
        title="NYC food contract radar"
        description="Current bids, prime-partner openings, named incumbents, and procurement forecasts from official New York City sources."
        actions={
          <>
            <ButtonLink href="/opportunities?lane=bid_now">Open bids</ButtonLink>
            <Link href="/imports" className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50">
              Source coverage <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </>
        }
      />

      <section aria-label="Source status" className="flex flex-col gap-3 border-b border-border pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-semibold">
            <Radio className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Official NYC sources
          </span>
          <Badge tone={radar.mode === "live" ? "good" : "warning"}>{radar.mode === "live" ? "Live feed" : "Verified fallback"}</Badge>
          {radar.sources.map((source) => (
            <Badge key={source.id}>{source.label}: {formatRadarCount(source.recordCount)}</Badge>
          ))}
        </div>
        <div className="text-xs text-muted">As of {formatRadarDate(radar.asOf)}</div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-emerald-700">Act now</div>
            <h2 className="mt-1 text-xl font-semibold">Open food pursuits</h2>
          </div>
          <Link href="/opportunities?lane=bid_now" className="text-sm font-medium text-accent hover:underline">See all direct bids</Link>
        </div>
        {radar.directBids.length === 0 ? (
          <EmptyState title="No direct food bid is open" detail="The partner and forecast lanes still contain acquisition work while the official feeds are monitored." />
        ) : (
          <Card className="border-emerald-200 bg-white">
            {radar.directBids.map((opportunity) => <RadarOpportunityRow key={opportunity.id} opportunity={opportunity} />)}
          </Card>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <KpiCard label="Direct bids open" value={formatRadarCount(radar.directOpen)} detail="Explicit food scope" />
        <KpiCard label="Critical actions" value={formatRadarCount(radar.critical)} detail="Deadline-weighted" />
        <KpiCard label="Due in 30 days" value={formatRadarCount(radar.due30)} detail="All qualified lanes" />
        <KpiCard label="Prime partner paths" value={formatRadarCount(radar.partnerPaths)} detail="Shelter and residential" />
        <KpiCard label="Capture forecasts" value={formatRadarCount(radar.forecasts)} detail="Before solicitation" />
        <KpiCard label="Named incumbents" value={formatRadarCount(radar.namedIncumbents)} detail="Official award notices" />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(310px,0.65fr)]">
        <Card>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Crosshair className="h-4 w-4 text-accent" aria-hidden="true" />
                <h2 className="text-sm font-semibold">Next-best-action queue</h2>
              </div>
              <p className="mt-1 text-sm text-muted">Ordered by direct scope, deadline, source status, and relationship value.</p>
            </div>
            <Link href="/opportunities" className="text-sm font-medium text-accent hover:underline">Work full queue</Link>
          </div>
          {radar.actionQueue.length ? radar.actionQueue.map((opportunity) => (
            <RadarOpportunityRow key={opportunity.id} opportunity={opportunity} showSummary={false} />
          )) : <EmptyState title="No current actions" detail="No qualified record is active in the official feeds." />}
        </Card>

        <div className="space-y-5">
          <Card className="bg-zinc-950 text-white">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <BadgeCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Evidence standard
            </div>
            <dl className="mt-5 space-y-4 text-sm">
              <div className="border-t border-white/15 pt-4">
                <dt className="font-medium text-white">Evidence</dt>
                <dd className="mt-1 leading-5 text-zinc-300">Published scope, agency, deadline, awardee, amount, and official contact.</dd>
              </div>
              <div className="border-t border-white/15 pt-4">
                <dt className="font-medium text-white">Inference</dt>
                <dd className="mt-1 leading-5 text-zinc-300">A shelter or housing prime may need meals; subcontracting is not assumed.</dd>
              </div>
              <div className="border-t border-white/15 pt-4">
                <dt className="font-medium text-white">Contact rule</dt>
                <dd className="mt-1 leading-5 text-zinc-300">No person or email is added unless it appears in the notice or a user enters it.</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Capture horizon</h2>
            </div>
            <div className="mt-4 space-y-4">
              {radar.forecastTargets.map((opportunity) => (
                <div key={opportunity.id} className="border-t border-border pt-4 first:border-0 first:pt-0">
                  <Link href={`/opportunities/${opportunity.id}`} className="text-sm font-semibold leading-5 hover:text-accent">{opportunity.title}</Link>
                  <div className="mt-1 text-xs text-muted">{opportunity.agency}</div>
                  <div className="mt-2 text-xs font-medium text-amber-700">Start {formatRadarDate(opportunity.anticipatedStartAt)}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <Card>
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Handshake className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Prime relationship targets</h2>
            </div>
            <Link href="/opportunities?lane=partner_path" className="text-sm font-medium text-accent hover:underline">View partner lane</Link>
          </div>
          {radar.partnerTargets.map((opportunity) => (
            <RadarOpportunityRow key={opportunity.id} opportunity={opportunity} showSummary={false} />
          ))}
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Agency concentration</h2>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="pb-3 pr-3">Agency</th>
                  <th className="pb-3 pr-3">Qualified</th>
                  <th className="pb-3 pr-3">Direct / awards</th>
                  <th className="pb-3">Published value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {radar.agencyMix.map((agency) => (
                  <tr key={agency.agency}>
                    <td className="py-3 pr-3 font-medium">{agency.agency}</td>
                    <td className="py-3 pr-3">{formatRadarCount(agency.count)}</td>
                    <td className="py-3 pr-3">{formatRadarCount(agency.direct)}</td>
                    <td className="py-3">{formatRadarAmount(agency.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-muted">Incumbent intelligence</div>
            <h2 className="mt-1 text-xl font-semibold">Recent food awards</h2>
          </div>
          <Link href="/opportunities?lane=market_watch" className="text-sm font-medium text-accent hover:underline">See all award history</Link>
        </div>
        <Card>
          {radar.marketTargets.map((opportunity) => <RadarOpportunityRow key={opportunity.id} opportunity={opportunity} showSummary={false} />)}
        </Card>
      </section>

      <section className="flex flex-col gap-4 border-y border-border py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <DatabaseZap className="mt-0.5 h-5 w-5 text-accent" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">Market history remains available</h2>
            <p className="mt-1 text-sm text-muted">Checkbook contract history supports incumbent and expiration research after the live pursuit queue is qualified.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/contracts" className="rounded-md border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50">Contract archive</Link>
          <Link href="/vendors" className="rounded-md border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50">Prime map</Link>
        </div>
      </section>
    </div>
  );
}
