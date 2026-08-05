import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { compileRadarDataset } from "@/lib/radar/compile";
import { fetchCityRecordRadarInputs } from "@/lib/radar/city-record";
import type {
  RadarDataset,
  RadarFilters,
  RadarLane,
  RadarOpportunity,
  RadarPriority,
  RadarSource,
} from "@/lib/radar/types";

export type RadarSummary = {
  mode: RadarDataset["mode"];
  asOf: string;
  generatedAt: string;
  sources: RadarDataset["sources"];
  directOpen: number;
  critical: number;
  due30: number;
  partnerPaths: number;
  forecasts: number;
  namedIncumbents: number;
  officialContacts: number;
  actionQueue: RadarOpportunity[];
  directBids: RadarOpportunity[];
  partnerTargets: RadarOpportunity[];
  forecastTargets: RadarOpportunity[];
  marketTargets: RadarOpportunity[];
  agencyMix: Array<{ agency: string; count: number; direct: number; value: number }>;
};

const LIVE_CACHE_TTL_MS = 30 * 60 * 1_000;
let liveCache: { expiresAt: number; promise: Promise<RadarDataset> } | null = null;
let snapshotPromise: Promise<RadarDataset> | null = null;

export async function getRadarDataset(): Promise<RadarDataset> {
  const now = Date.now();
  if (liveCache && liveCache.expiresAt > now) return liveCache.promise;

  const promise = loadLiveDataset().catch(() => loadRadarSnapshot());
  liveCache = { expiresAt: now + LIVE_CACHE_TTL_MS, promise };
  return promise;
}

export async function getRadarSummary(): Promise<RadarSummary> {
  const dataset = await getRadarDataset();
  const opportunities = dataset.opportunities;
  const actionQueue = opportunities.filter(isActionable).slice(0, 12);

  return {
    mode: dataset.mode,
    asOf: dataset.asOf,
    generatedAt: dataset.generatedAt,
    sources: dataset.sources,
    directOpen: opportunities.filter((item) => item.lane === "bid_now" && item.status === "open").length,
    critical: opportunities.filter((item) => item.priority === "critical").length,
    due30: opportunities.filter(
      (item) =>
        item.lane === "bid_now" &&
        item.status === "open" &&
        item.daysUntilDue != null &&
        item.daysUntilDue >= 0 &&
        item.daysUntilDue <= 30,
    ).length,
    partnerPaths: opportunities.filter((item) => item.lane === "partner_path").length,
    forecasts: opportunities.filter((item) => item.lane === "capture_ahead").length,
    namedIncumbents: opportunities.filter((item) => Boolean(item.incumbentVendor)).length,
    officialContacts: opportunities.filter((item) => Boolean(item.contact)).length,
    actionQueue,
    directBids: opportunities.filter((item) => item.lane === "bid_now").slice(0, 8),
    partnerTargets: opportunities.filter((item) => item.lane === "partner_path").slice(0, 8),
    forecastTargets: opportunities.filter((item) => item.lane === "capture_ahead").slice(0, 6),
    marketTargets: opportunities.filter((item) => item.lane === "market_watch").slice(0, 8),
    agencyMix: summarizeAgencies(opportunities),
  };
}

export async function getRadarOpportunities(filters: RadarFilters = {}) {
  const dataset = await getRadarDataset();
  const query = filters.query?.trim().toLowerCase();

  return dataset.opportunities.filter((opportunity) => {
    if (filters.lane && opportunity.lane !== filters.lane) return false;
    if (filters.priority && opportunity.priority !== filters.priority) return false;
    if (filters.source && opportunity.source !== filters.source) return false;
    if (filters.agency && opportunity.agency !== filters.agency) return false;
    if (filters.onlyOpen && !["open", "released_no_deadline"].includes(opportunity.status)) return false;
    if (
      query &&
      ![
        opportunity.title,
        opportunity.summary,
        opportunity.agency,
        opportunity.pin,
        opportunity.incumbentVendor,
        opportunity.program,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query)
    ) {
      return false;
    }
    return true;
  });
}

export async function getRadarOpportunity(id: string) {
  const dataset = await getRadarDataset();
  return dataset.opportunities.find((opportunity) => opportunity.id === id) ?? null;
}

export async function getRadarFilterOptions() {
  const dataset = await getRadarDataset();
  return {
    agencies: Array.from(new Set(dataset.opportunities.map((item) => item.agency))).toSorted(),
    lanes: ["bid_now", "partner_path", "capture_ahead", "market_watch", "adjacent"] as RadarLane[],
    priorities: ["critical", "high", "medium", "low"] as RadarPriority[],
    sources: ["nyc_city_record", "passport_public", "mocs_procurement_plan"] as RadarSource[],
  };
}

async function loadLiveDataset() {
  if (process.env["RADAR_DISABLE_LIVE_FETCH"] === "1") return loadRadarSnapshot();
  const asOf = new Date();
  const live = await fetchCityRecordRadarInputs(asOf);
  return compileRadarDataset({
    solicitations: live.solicitations,
    awards: live.awards,
    asOf,
    generatedAt: live.fetchedAt,
    mode: "live",
  });
}

async function loadRadarSnapshot() {
  snapshotPromise ??= readRadarSnapshot();
  return snapshotPromise;
}

async function readRadarSnapshot(): Promise<RadarDataset> {
  const path = join(process.cwd(), "data", "procurement-radar.json.gz");
  const contents = await readFile(path);
  return JSON.parse(gunzipSync(contents).toString("utf8")) as RadarDataset;
}

function isActionable(opportunity: RadarOpportunity) {
  if (opportunity.priority === "critical" || opportunity.priority === "high") return true;
  return opportunity.lane === "bid_now" || opportunity.status === "released_no_deadline";
}

function summarizeAgencies(opportunities: RadarOpportunity[]) {
  const agencies = new Map<string, { agency: string; count: number; direct: number; value: number }>();
  for (const opportunity of opportunities) {
    const item = agencies.get(opportunity.agency) ?? { agency: opportunity.agency, count: 0, direct: 0, value: 0 };
    item.count += 1;
    item.direct += opportunity.lane === "bid_now" || opportunity.lane === "market_watch" ? 1 : 0;
    item.value += opportunity.amount ?? 0;
    agencies.set(opportunity.agency, item);
  }
  return Array.from(agencies.values())
    .toSorted((left, right) => right.direct - left.direct || right.count - left.count || right.value - left.value)
    .slice(0, 10);
}
