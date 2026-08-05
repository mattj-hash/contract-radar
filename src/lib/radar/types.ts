export const RADAR_LANES = ["bid_now", "partner_path", "capture_ahead", "market_watch", "adjacent"] as const;

export type RadarLane = (typeof RADAR_LANES)[number];

export type RadarSource = "nyc_city_record" | "passport_public" | "mocs_procurement_plan";

export type RadarRecordKind = "solicitation" | "award" | "passport_release" | "forecast";

export type RadarRecordStatus =
  | "open"
  | "released_no_deadline"
  | "forecast"
  | "awarded"
  | "responses_received";

export type RadarPriority = "critical" | "high" | "medium" | "low";

export type RadarConfidence = "high" | "medium" | "low";

export type RadarContact = {
  name: string | null;
  email: string | null;
  phone: string | null;
  provenance: "official_notice";
};

export type RadarInput = {
  id: string;
  source: RadarSource;
  sourceRecordId: string;
  sourceUrl: string;
  kind: RadarRecordKind;
  status: RadarRecordStatus;
  title: string;
  agency: string;
  summary: string;
  category: string | null;
  program: string | null;
  procurementMethod: string | null;
  pin: string | null;
  publishedAt: string | null;
  dueAt: string | null;
  anticipatedStartAt: string | null;
  anticipatedEndAt: string | null;
  amount: number | null;
  incumbentVendor: string | null;
  contact: RadarContact | null;
  documentUrls: string[];
};

export type RadarEvidence = {
  matchedFoodKeywords: string[];
  matchedContextKeywords: string[];
  matchedAdjacentKeywords: string[];
  directEvidence: string[];
  inferences: string[];
};

export type RadarOpportunity = RadarInput & {
  lane: RadarLane;
  score: number;
  priority: RadarPriority;
  confidence: RadarConfidence;
  daysUntilDue: number | null;
  daysUntilStart: number | null;
  evidence: RadarEvidence;
  recommendedAction: string;
  recommendedTargetRole: string;
};

export type RadarSourceHealth = {
  id: RadarSource;
  label: string;
  url: string;
  mode: "live" | "verified_snapshot";
  checkedAt: string;
  recordCount: number;
  detail: string;
};

export type RadarDataset = {
  generatedAt: string;
  asOf: string;
  mode: "live" | "snapshot";
  sources: RadarSourceHealth[];
  opportunities: RadarOpportunity[];
};

export type RadarFilters = {
  query?: string | undefined;
  lane?: RadarLane | undefined;
  priority?: RadarPriority | undefined;
  source?: RadarSource | undefined;
  agency?: string | undefined;
  onlyOpen?: boolean | undefined;
};
