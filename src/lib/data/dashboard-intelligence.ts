import {
  calculateDaysUntilEnd,
  classifyExpirationStage,
  classifyPriority,
  type ExpirationStage,
} from "@/lib/agents/scoring";
import type { Database } from "@/lib/database.types";

type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];

export type DashboardOpportunity = OpportunityRow & {
  contract: ContractRow | null;
  contactCount: number;
};

export type DashboardStageSummary = {
  stage: ExpirationStage;
  label: string;
  count: number;
  share: number;
  description: string;
};

export type DashboardCategorySummary = {
  label: string;
  count: number;
  share: number;
};

export type DashboardAgencySummary = {
  agency: string;
  opportunities: number;
  highPriority: number;
  urgent: number;
  currentAmount: number;
};

export type DashboardPrimeSummary = {
  vendor: string;
  opportunities: number;
  highPriority: number;
  contactGaps: number;
  currentAmount: number;
};

export type DashboardHighlight = {
  label: string;
  value: number;
  detail: string;
};

export type DashboardIntelligence = {
  topOpportunities: DashboardOpportunity[];
  commandQueue: DashboardOpportunity[];
  captureStages: DashboardStageSummary[];
  opportunityTypes: DashboardCategorySummary[];
  topAgencies: DashboardAgencySummary[];
  topPrimes: DashboardPrimeSummary[];
  highlights: DashboardHighlight[];
  futureOpportunities: number;
};

const stageDetails: Record<ExpirationStage, { label: string; description: string; rank: number }> = {
  urgent: { label: "0-90 days", description: "Immediate contact research and review.", rank: 0 },
  capture: { label: "91-180 days", description: "Build prime relationship path.", rank: 1 },
  outreach: { label: "181-270 days", description: "Start early partner conversations.", rank: 2 },
  warm_path: { label: "271-365 days", description: "Warm relationship development.", rank: 3 },
  research: { label: "366-540 days", description: "Monitor and enrich manually.", rank: 4 },
  watch: { label: "Watch / history", description: "Long-horizon or stale expired records.", rank: 5 },
  expired_recently: { label: "Recently expired", description: "Check manually before action.", rank: 6 },
  unknown: { label: "Unknown date", description: "End date missing in Checkbook.", rank: 7 },
};

const priorityRank: Record<string, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function buildDashboardIntelligence(
  opportunities: DashboardOpportunity[],
  today = new Date(),
): DashboardIntelligence {
  const normalized = opportunities.map((opportunity) =>
    normalizeOpportunityTiming(opportunity, opportunity.contract?.end_date ?? null, today),
  );
  const active = normalized.filter((opportunity) => opportunity.opportunity_type !== "Ignore");
  const total = active.length || 1;
  const rankedTop = uniqueContractSignals(active.toSorted(compareOpportunities));
  const rankedQueue = uniqueContractSignals(
    active.filter(isCommandCandidate).toSorted(compareCommandQueue),
  );

  return {
    topOpportunities: rankedTop.slice(0, 12),
    commandQueue: rankedQueue.slice(0, 8),
    captureStages: summarizeStages(active, total),
    opportunityTypes: summarizeCategories(active.map((opportunity) => opportunity.opportunity_type), total, 6),
    topAgencies: summarizeAgencies(active),
    topPrimes: summarizePrimes(active),
    highlights: summarizeHighlights(active),
    futureOpportunities: active.filter((opportunity) => (opportunity.days_until_end ?? -1) >= 0).length,
  };
}

function uniqueContractSignals(opportunities: DashboardOpportunity[]) {
  const seen = new Set<string>();

  return opportunities.filter((opportunity) => {
    const contract = opportunity.contract;
    const key = contract
      ? `${contract.source_contract_id}|${contract.prime_vendor_name}`
      : `opportunity:${opportunity.id}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function normalizeOpportunityTiming<
  T extends Pick<OpportunityRow, "days_until_end" | "fit_score" | "expiration_stage" | "priority">,
>(
  opportunity: T,
  contractEndDate: string | null,
  today = new Date(),
) {
  const daysUntilEnd = calculateDaysUntilEnd(contractEndDate, today);
  const expirationStage = classifyExpirationStage(daysUntilEnd);
  return {
    ...opportunity,
    days_until_end: daysUntilEnd,
    expiration_stage: expirationStage,
    priority: classifyPriority(opportunity.fit_score, expirationStage),
  };
}

function summarizeStages(opportunities: DashboardOpportunity[], total: number) {
  const counts = new Map<ExpirationStage, number>();

  for (const opportunity of opportunities) {
    const stage = normalizeStage(opportunity.expiration_stage);
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
  }

  return Object.entries(stageDetails)
    .map(([stage, detail]) => ({
      stage: stage as ExpirationStage,
      label: detail.label,
      count: counts.get(stage as ExpirationStage) ?? 0,
      share: Math.round(((counts.get(stage as ExpirationStage) ?? 0) / total) * 100),
      description: detail.description,
    }))
    .sort((left, right) => stageDetails[left.stage].rank - stageDetails[right.stage].rank);
}

function summarizeCategories(values: string[], total: number, limit: number): DashboardCategorySummary[] {
  const counts = new Map<string, number>();

  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count, share: Math.round((count / total) * 100) }))
    .toSorted((left, right) => right.count - left.count || left.label.localeCompare(right.label))
    .slice(0, limit);
}

function summarizeAgencies(opportunities: DashboardOpportunity[]) {
  const summaries = new Map<string, DashboardAgencySummary>();

  for (const opportunity of opportunities) {
    const agency = opportunity.contract?.contracting_agency ?? "Unknown agency";
    const current = summaries.get(agency) ?? {
      agency,
      opportunities: 0,
      highPriority: 0,
      urgent: 0,
      currentAmount: 0,
    };

    current.opportunities += 1;
    current.currentAmount += opportunity.contract?.current_amount ?? 0;
    current.highPriority += opportunity.priority === "high" ? 1 : 0;
    current.urgent += opportunity.expiration_stage === "urgent" ? 1 : 0;
    summaries.set(agency, current);
  }

  return Array.from(summaries.values())
    .toSorted(
      (left, right) =>
        right.highPriority - left.highPriority ||
        right.urgent - left.urgent ||
        right.opportunities - left.opportunities ||
        left.agency.localeCompare(right.agency),
    )
    .slice(0, 8);
}

function summarizePrimes(opportunities: DashboardOpportunity[]) {
  const summaries = new Map<string, DashboardPrimeSummary>();

  for (const opportunity of opportunities) {
    const vendor = opportunity.contract?.prime_vendor_name ?? "Unknown prime";
    const current = summaries.get(vendor) ?? {
      vendor,
      opportunities: 0,
      highPriority: 0,
      contactGaps: 0,
      currentAmount: 0,
    };

    current.opportunities += 1;
    current.currentAmount += opportunity.contract?.current_amount ?? 0;
    current.highPriority += opportunity.priority === "high" ? 1 : 0;
    current.contactGaps += opportunity.contactCount === 0 ? 1 : 0;
    summaries.set(vendor, current);
  }

  return Array.from(summaries.values())
    .toSorted(
      (left, right) =>
        right.highPriority - left.highPriority ||
        right.contactGaps - left.contactGaps ||
        right.opportunities - left.opportunities ||
        left.vendor.localeCompare(right.vendor),
    )
    .slice(0, 8);
}

function summarizeHighlights(opportunities: DashboardOpportunity[]) {
  const visibleSubvendor = opportunities.filter((opportunity) => opportunity.contract?.includes_subvendors).length;
  const hiddenPath = opportunities.filter((opportunity) =>
    ["Likely Food Subcontract", "Prime Relationship Target"].includes(opportunity.opportunity_type),
  ).length;
  const urgentHigh = opportunities.filter(
    (opportunity) => opportunity.priority === "high" && opportunity.expiration_stage === "urgent",
  ).length;
  const contactGaps = opportunities.filter((opportunity) => opportunity.contactCount === 0).length;

  return [
    {
      label: "Urgent high-priority",
      value: urgentHigh,
      detail: "Future opportunities inside 90 days with high fit.",
    },
    {
      label: "Visible subvendor signal",
      value: visibleSubvendor,
      detail: "Checkbook indicates subvendors on the prime contract.",
    },
    {
      label: "Hidden food-service path",
      value: hiddenPath,
      detail: "Shelter or residential scope without a visible food subvendor.",
    },
    {
      label: "Manual contact gaps",
      value: contactGaps,
      detail: "No verified person has been entered by the user.",
    },
  ];
}

function compareOpportunities(left: DashboardOpportunity, right: DashboardOpportunity) {
  return (
    rankPriority(left.priority) - rankPriority(right.priority) ||
    right.fit_score - left.fit_score ||
    rankStage(left.expiration_stage) - rankStage(right.expiration_stage) ||
    rankDays(left.days_until_end) - rankDays(right.days_until_end)
  );
}

function compareCommandQueue(left: DashboardOpportunity, right: DashboardOpportunity) {
  return (
    rankStage(left.expiration_stage) - rankStage(right.expiration_stage) ||
    right.fit_score - left.fit_score ||
    rankDays(left.days_until_end) - rankDays(right.days_until_end) ||
    left.contactCount - right.contactCount
  );
}

function isCommandCandidate(opportunity: DashboardOpportunity) {
  const daysUntilEnd = opportunity.days_until_end;

  return (
    opportunity.opportunity_type !== "Ignore" &&
    opportunity.fit_score >= 60 &&
    daysUntilEnd != null &&
    daysUntilEnd >= -180 &&
    daysUntilEnd <= 270
  );
}

function rankPriority(priority: string) {
  return priorityRank[priority] ?? 9;
}

function rankStage(stage: string) {
  return stageDetails[normalizeStage(stage)].rank;
}

function rankDays(daysUntilEnd: number | null) {
  if (daysUntilEnd == null) {
    return 9999;
  }

  return daysUntilEnd < 0 ? 9998 : daysUntilEnd;
}

function normalizeStage(stage: string): ExpirationStage {
  return stage in stageDetails ? (stage as ExpirationStage) : "unknown";
}
