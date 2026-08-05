import Link from "next/link";
import { Filter, Search } from "lucide-react";
import { RadarOpportunityRow } from "@/components/radar-opportunity-row";
import { Badge, Card, EmptyState, Field, PageHeader, inputClass } from "@/components/ui";
import { getRadarFilterOptions, getRadarOpportunities } from "@/lib/radar/data";
import { formatRadarCount, laneLabels, sourceLabels } from "@/lib/radar/presentation";
import {
  RADAR_LANES,
  type RadarFilters,
  type RadarLane,
  type RadarPriority,
  type RadarSource,
} from "@/lib/radar/types";

type OpportunitiesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const priorities: RadarPriority[] = ["critical", "high", "medium", "low"];
const sources: RadarSource[] = ["nyc_city_record", "passport_public", "mocs_procurement_plan"];
const pageSize = 50;

export default async function OpportunitiesPage({ searchParams }: OpportunitiesPageProps) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const requestedPage = numberParam(params["page"], 1) ?? 1;
  const [opportunities, options] = await Promise.all([getRadarOpportunities(filters), getRadarFilterOptions()]);
  const pageCount = Math.max(1, Math.ceil(opportunities.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const items = opportunities.slice((page - 1) * pageSize, page * pageSize);
  const first = opportunities.length ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, opportunities.length);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pursuit queue"
        description="Qualified official NYC procurement records, separated by direct bid, prime-partner path, forecast, and market intelligence."
      />

      <Card>
        <div className="mb-4 flex items-center gap-2">
          <Filter className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Qualify the queue</h2>
        </div>
        <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <Field label="Keyword">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" aria-hidden="true" />
              <input name="q" defaultValue={filters.query ?? ""} className={`${inputClass} pl-9`} placeholder="Scope, agency, PIN, prime" />
            </div>
          </Field>
          <Field label="Lane">
            <select name="lane" defaultValue={filters.lane ?? ""} className={inputClass}>
              <option value="">All qualified lanes</option>
              {options.lanes.map((lane) => <option key={lane} value={lane}>{laneLabels[lane]}</option>)}
            </select>
          </Field>
          <Field label="Priority">
            <select name="priority" defaultValue={filters.priority ?? ""} className={inputClass}>
              <option value="">All priorities</option>
              {options.priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
            </select>
          </Field>
          <Field label="Source">
            <select name="source" defaultValue={filters.source ?? ""} className={inputClass}>
              <option value="">All official sources</option>
              {options.sources.map((source) => <option key={source} value={source}>{sourceLabels[source]}</option>)}
            </select>
          </Field>
          <Field label="Agency">
            <select name="agency" defaultValue={filters.agency ?? ""} className={inputClass}>
              <option value="">All agencies</option>
              {options.agencies.map((agency) => <option key={agency} value={agency}>{agency}</option>)}
            </select>
          </Field>
          <div className="flex items-end gap-2">
            <button type="submit" className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-teal-800">Apply</button>
            <Link href="/opportunities" className="inline-flex h-10 items-center rounded-md border border-border bg-white px-3 text-sm font-medium hover:bg-zinc-50">Reset</Link>
          </div>
          <label className="flex items-center gap-2 text-sm md:col-span-2 xl:col-span-6">
            <input type="checkbox" name="open" value="1" defaultChecked={filters.onlyOpen} className="h-4 w-4 accent-teal-700" />
            Show open or released opportunities only
          </label>
        </form>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Qualified records</h2>
          <p className="mt-1 text-xs text-muted">Showing {formatRadarCount(first)}-{formatRadarCount(last)} of {formatRadarCount(opportunities.length)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.lane ? <Badge tone="accent">{laneLabels[filters.lane]}</Badge> : null}
          {filters.priority ? <Badge>{filters.priority}</Badge> : null}
          {filters.onlyOpen ? <Badge tone="good">Open only</Badge> : null}
        </div>
      </div>

      {items.length ? (
        <Card>
          {items.map((opportunity) => <RadarOpportunityRow key={opportunity.id} opportunity={opportunity} />)}
        </Card>
      ) : (
        <EmptyState title="No qualified opportunities match" detail="Clear one or more filters to return to the full official-source queue." />
      )}

      {pageCount > 1 ? (
        <nav aria-label="Pagination" className="flex items-center justify-between border-t border-border pt-5 text-sm">
          <span className="text-muted">Page {page} of {pageCount}</span>
          <div className="flex gap-2">
            {page > 1 ? <Link href={pageHref(params, page - 1)} className="rounded-md border border-border bg-white px-3 py-2 font-medium hover:bg-zinc-50">Previous</Link> : null}
            {page < pageCount ? <Link href={pageHref(params, page + 1)} className="rounded-md border border-border bg-white px-3 py-2 font-medium hover:bg-zinc-50">Next</Link> : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

function parseFilters(params: Record<string, string | string[] | undefined>): RadarFilters {
  const lane = stringParam(params["lane"]);
  const priority = stringParam(params["priority"]);
  const source = stringParam(params["source"]);
  const agency = stringParam(params["agency"]);
  const query = stringParam(params["q"]);

  return {
    query: query || undefined,
    lane: RADAR_LANES.includes(lane as RadarLane) ? lane as RadarLane : undefined,
    priority: priorities.includes(priority as RadarPriority) ? priority as RadarPriority : undefined,
    source: sources.includes(source as RadarSource) ? source as RadarSource : undefined,
    agency: agency || undefined,
    onlyOpen: stringParam(params["open"]) === "1",
  };
}

function pageHref(params: Record<string, string | string[] | undefined>, page: number) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "page") continue;
    const selected = Array.isArray(value) ? value[0] : value;
    if (selected) search.set(key, selected);
  }
  search.set("page", String(page));
  return `/opportunities?${search.toString()}`;
}

function stringParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function numberParam(value: string | string[] | undefined, minimum: number) {
  const parsed = Number(stringParam(value));
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : undefined;
}
