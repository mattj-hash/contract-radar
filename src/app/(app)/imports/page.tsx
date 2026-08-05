import { ArrowUpRight, CheckCircle2, Database, FileClock, Radio, ShieldCheck } from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui";
import { getRadarDataset } from "@/lib/radar/data";
import { formatRadarCount, formatRadarDate, laneLabels } from "@/lib/radar/presentation";
import type { RadarLane } from "@/lib/radar/types";

export default async function SourcesPage() {
  const dataset = await getRadarDataset();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Source coverage"
        description="Provenance, freshness, and record coverage for the official NYC procurement feeds behind the pursuit queue."
      />

      <section className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-semibold">
            <Radio className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Radar dataset
          </span>
          <Badge tone={dataset.mode === "live" ? "good" : "warning"}>{dataset.mode === "live" ? "Live" : "Verified fallback"}</Badge>
          <Badge>{formatRadarCount(dataset.opportunities.length)} qualified records</Badge>
        </div>
        <div className="text-xs text-muted">Generated {formatRadarDate(dataset.generatedAt)}</div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        {dataset.sources.map((source) => (
          <Card key={source.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium uppercase tracking-wide text-muted">{source.mode === "live" ? "Live API" : "Verified snapshot"}</div>
                <h2 className="mt-1 text-base font-semibold">{source.label}</h2>
              </div>
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            </div>
            <div className="mt-5 text-3xl font-semibold">{formatRadarCount(source.recordCount)}</div>
            <div className="mt-1 text-xs text-muted">qualified records in the current radar</div>
            <p className="mt-4 text-sm leading-6 text-muted">{source.detail}</p>
            <a href={source.url} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline">
              Open official source <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </Card>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <Card>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Qualified coverage by lane</h2>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="pb-3 pr-3">Lane</th>
                  <th className="pb-3 pr-3">NYC City Record</th>
                  <th className="pb-3 pr-3">PASSPort</th>
                  <th className="pb-3 pr-3">MOCS plan</th>
                  <th className="pb-3">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(["bid_now", "partner_path", "capture_ahead", "market_watch", "adjacent"] as RadarLane[]).map((lane) => {
                  const cityRecord = count(dataset, lane, "nyc_city_record");
                  const passport = count(dataset, lane, "passport_public");
                  const mocs = count(dataset, lane, "mocs_procurement_plan");
                  return (
                    <tr key={lane}>
                      <td className="py-3 pr-3 font-medium">{laneLabels[lane]}</td>
                      <td className="py-3 pr-3">{formatRadarCount(cityRecord)}</td>
                      <td className="py-3 pr-3">{formatRadarCount(passport)}</td>
                      <td className="py-3 pr-3">{formatRadarCount(mocs)}</td>
                      <td className="py-3 font-semibold">{formatRadarCount(cityRecord + passport + mocs)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-5">
          <Card>
            <div className="flex items-center gap-2">
              <FileClock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Refresh policy</h2>
            </div>
            <dl className="mt-4 space-y-4 text-sm">
              <div className="border-t border-border pt-4 first:border-0 first:pt-0">
                <dt className="font-medium">City Record</dt>
                <dd className="mt-1 leading-5 text-muted">Loaded from NYC Open Data and cached for 30 minutes per running instance.</dd>
              </div>
              <div className="border-t border-border pt-4">
                <dt className="font-medium">PASSPort and MOCS plans</dt>
                <dd className="mt-1 leading-5 text-muted">Verified records packaged with the release because those public systems do not expose an equivalent stable feed.</dd>
              </div>
              <div className="border-t border-border pt-4">
                <dt className="font-medium">Failure fallback</dt>
                <dd className="mt-1 leading-5 text-muted">A compressed official-data snapshot keeps the radar usable when NYC Open Data is unavailable.</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Source boundary</h2>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted">Imported procurement facts come only from official NYC sources. No Google, LinkedIn, Apollo, HubSpot, scraping, email sending, or external AI service is used.</p>
            <p className="mt-3 text-sm leading-6 text-muted">Individual contacts appear only when published in an official notice or entered manually by a user.</p>
          </Card>
        </div>
      </section>
    </div>
  );
}

function count(dataset: Awaited<ReturnType<typeof getRadarDataset>>, lane: RadarLane, source: "nyc_city_record" | "passport_public" | "mocs_procurement_plan") {
  return dataset.opportunities.filter((item) => item.lane === lane && item.source === source).length;
}
