import { MOCS_FORECAST_INPUTS, PASSPORT_PUBLIC_INPUTS } from "@/lib/radar/fixtures";
import { scoreRadarOpportunity, shouldIncludeRadarOpportunity } from "@/lib/radar/scoring";
import type { RadarDataset, RadarInput, RadarOpportunity, RadarSource, RadarSourceHealth } from "@/lib/radar/types";
import { CITY_RECORD_DATASET_URL } from "@/lib/radar/city-record";

export function compileRadarDataset({
  solicitations,
  awards,
  asOf,
  generatedAt,
  mode,
}: {
  solicitations: RadarInput[];
  awards: RadarInput[];
  asOf: Date;
  generatedAt: string;
  mode: "live" | "snapshot";
}): RadarDataset {
  const scored = [...solicitations, ...awards, ...PASSPORT_PUBLIC_INPUTS, ...MOCS_FORECAST_INPUTS]
    .map((input) => scoreRadarOpportunity(input, asOf))
    .filter(shouldIncludeRadarOpportunity);
  const opportunities = deduplicate(scored).toSorted(compareRadarOpportunities);

  return {
    generatedAt,
    asOf: asOf.toISOString().slice(0, 10),
    mode,
    sources: buildSourceHealth(opportunities, generatedAt, mode),
    opportunities,
  };
}

function deduplicate(opportunities: RadarOpportunity[]) {
  const selected = new Map<string, RadarOpportunity>();

  for (const opportunity of opportunities) {
    const key = [
      opportunity.source,
      opportunity.kind,
      opportunity.pin ?? opportunity.sourceRecordId,
      opportunity.incumbentVendor ?? "",
    ].join("|");
    const existing = selected.get(key);
    if (!existing || dateRank(opportunity.publishedAt) > dateRank(existing.publishedAt)) {
      selected.set(key, opportunity);
    }
  }

  return Array.from(selected.values());
}

function buildSourceHealth(opportunities: RadarOpportunity[], checkedAt: string, mode: "live" | "snapshot") {
  const definitions: Record<RadarSource, Omit<RadarSourceHealth, "recordCount">> = {
    nyc_city_record: {
      id: "nyc_city_record",
      label: "NYC City Record Open Data",
      url: CITY_RECORD_DATASET_URL,
      mode: mode === "live" ? "live" : "verified_snapshot",
      checkedAt,
      detail:
        mode === "live"
          ? "Official daily solicitation and award feed loaded live from NYC Open Data."
          : "Official daily solicitation and award feed loaded from the bundled verified fallback.",
    },
    passport_public: {
      id: "passport_public",
      label: "PASSPort Public",
      url: "https://passport.cityofnewyork.us/page.aspx/en/rfp/request_browse_public",
      mode: "verified_snapshot",
      checkedAt: "2026-08-05T12:00:00-04:00",
      detail: "Released public RFx records verified in Procurement Navigator; no undocumented contact data is added.",
    },
    mocs_procurement_plan: {
      id: "mocs_procurement_plan",
      label: "MOCS FY27 Procurement Plans",
      url: "https://www.nyc.gov/site/mocs/resources/standard-prof-services-ll63.page",
      mode: "verified_snapshot",
      checkedAt: "2026-08-05T12:00:00-04:00",
      detail: "Official Local Law 63 forecast and renewal workbooks for FY27.",
    },
  };

  return (Object.keys(definitions) as RadarSource[]).map((source) => ({
    ...definitions[source],
    recordCount: opportunities.filter((opportunity) => opportunity.source === source).length,
  }));
}

function compareRadarOpportunities(left: RadarOpportunity, right: RadarOpportunity) {
  return (
    priorityRank(left.priority) - priorityRank(right.priority) ||
    laneRank(left.lane) - laneRank(right.lane) ||
    dueRank(left.daysUntilDue) - dueRank(right.daysUntilDue) ||
    right.score - left.score ||
    dateRank(right.publishedAt) - dateRank(left.publishedAt) ||
    left.title.localeCompare(right.title)
  );
}

function priorityRank(priority: RadarOpportunity["priority"]) {
  return { critical: 0, high: 1, medium: 2, low: 3 }[priority];
}

function laneRank(lane: RadarOpportunity["lane"]) {
  return { bid_now: 0, partner_path: 1, capture_ahead: 2, adjacent: 3, market_watch: 4 }[lane];
}

function dueRank(days: number | null) {
  if (days == null) return 9_999;
  if (days < 0) return 9_998;
  return days;
}

function dateRank(value: string | null) {
  if (!value) return 0;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}
