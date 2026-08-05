import type {
  RadarConfidence,
  RadarInput,
  RadarLane,
  RadarOpportunity,
  RadarPriority,
} from "@/lib/radar/types";

export const directFoodKeywords = [
  "food service",
  "food services",
  "foodservice",
  "prepared meal",
  "prepared meals",
  "meal program",
  "meal programs",
  "home delivered meal",
  "home delivered meals",
  "congregate meal",
  "catering",
  "caterer",
  "breakfast",
  "lunch",
  "dinner",
  "feeding",
  "grocery store",
  "groceries operator",
  "food operator",
  "restaurant operator",
  "food concession",
  "food facility",
  "food service facility",
  "meal delivery",
] as const;

export const foodSupplyKeywords = [
  "foods",
  "food products",
  "fresh food",
  "frozen food",
  "shelf stable",
  "shelf-stable",
  "baby food",
  "bakery",
  "fresh produce",
  "produce delivery",
  "produce supply",
  "fruits and vegetables",
  "fruit and vegetable",
  "beverage",
  "grocer",
  "grocery",
  "kosher food",
  "halal food",
  "nutritional supplement",
] as const;

export const contextKeywords = [
  "shelter",
  "homeless",
  "supportive housing",
  "emergency housing",
  "safe haven",
  "stabilization bed",
  "residential care",
  "residential services",
  "older adult center",
  "senior center",
  "domestic violence",
  "sanctuary facilities",
] as const;

export const adjacentKeywords = [
  "cafeteria experience",
  "cafeteria equipment",
  "kitchen equipment",
  "food service equipment",
  "foodservice products",
  "compostable foodservice",
  "refrigeration systems",
  "kitchen hood",
] as const;

const targetAgencies = [
  "HOMELESS SERVICES",
  "SOCIAL SERVICES",
  "HUMAN RESOURCES ADMINISTRATION",
  "ADMINISTRATION FOR CHILDREN'S SERVICES",
  "AGING",
  "HEALTH AND MENTAL HYGIENE",
  "CORRECTION",
  "EDUCATION",
  "PARKS AND RECREATION",
  "ECONOMIC DEVELOPMENT CORPORATION",
  "CITYWIDE ADMINISTRATIVE SERVICES",
];

const operatingWords = [
  "operate",
  "operation",
  "operator",
  "meal delivery",
  "food delivery",
  "food supply",
  "supply and delivery",
  "catering services",
  "meal services",
];
const constructionWords = ["construction", "renovation", "rehabilitation", "repair", "removal", "transfer", "equipment"];

export function scoreRadarOpportunity(input: RadarInput, asOf = new Date()): RadarOpportunity {
  const haystack = normalizeText([input.title, input.summary, input.category, input.program].filter(Boolean).join(" "));
  const headline = normalizeText([input.title, input.category, input.program].filter(Boolean).join(" "));
  const matchedDirect = matches(haystack, directFoodKeywords);
  const matchedSupply = matches(haystack, foodSupplyKeywords);
  const matchedContext = matches(haystack, contextKeywords);
  const matchedHeadlineContext = matches(headline, contextKeywords);
  const matchedAdjacent = matches(haystack, adjacentKeywords);
  const hasOperatingSignal = matches(haystack, operatingWords).length > 0;
  const hasConstructionSignal = matches(haystack, constructionWords).length > 0;
  const hasDirectFood = matchedDirect.length > 0 || matchedSupply.length > 0;
  const directOperatingFood = matchedDirect.length > 0 && hasOperatingSignal;
  const agencySignal = targetAgencies.some((agency) => normalizeText(input.agency).includes(normalizeText(agency)));
  const daysUntilDue = differenceInDays(input.dueAt, asOf);
  const daysUntilStart = differenceInDays(input.anticipatedStartAt, asOf);

  let score = 0;
  if (matchedDirect.length > 0) score += 48;
  if (matchedSupply.length > 0) score += 38;
  if (directOperatingFood) score += 12;
  if (matchedContext.length > 0) score += 35;
  if (agencySignal) score += 8;
  if (input.kind === "solicitation" && daysUntilDue != null && daysUntilDue >= 4 && daysUntilDue <= 90) score += 15;
  if (input.kind === "solicitation" && daysUntilDue != null && daysUntilDue > 90 && daysUntilDue <= 180) score += 9;
  if (input.status === "released_no_deadline") score += 12;
  if (input.kind === "forecast" && daysUntilStart != null && daysUntilStart >= 0 && daysUntilStart <= 365) score += 12;
  if (input.procurementMethod?.toLowerCase().includes("proposal")) score += 5;
  if (input.contact) score += 4;
  if ((input.amount ?? 0) >= 1_000_000) score += 5;
  if (matchedContext.length > 0 && input.incumbentVendor) score += 12;
  if (matchedAdjacent.length > 0 && !directOperatingFood) score -= 18;
  if (hasConstructionSignal && !directOperatingFood && matchedSupply.length === 0) score -= 18;
  if (input.status === "awarded" || input.status === "responses_received") score -= 8;
  score = clamp(score, 0, 100);

  const lane = classifyLane({
    input,
    hasDirectFood,
    directOperatingFood,
    matchedContext,
    matchedHeadlineContext,
    matchedAdjacent,
  });
  const priority = classifyPriority(input, lane, score, daysUntilDue, daysUntilStart);
  const confidence = classifyConfidence(hasDirectFood, directOperatingFood, matchedContext, lane);
  const directEvidence = buildDirectEvidence(input, matchedDirect, matchedSupply, matchedAdjacent);
  const inferences = buildInferences(input, lane, matchedContext);

  return {
    ...input,
    lane,
    score,
    priority,
    confidence,
    daysUntilDue,
    daysUntilStart,
    evidence: {
      matchedFoodKeywords: unique([...matchedDirect, ...matchedSupply]),
      matchedContextKeywords: matchedContext,
      matchedAdjacentKeywords: matchedAdjacent,
      directEvidence,
      inferences,
    },
    recommendedAction: recommendedAction(input, lane, daysUntilDue),
    recommendedTargetRole: recommendedTargetRole(input, lane),
  };
}

export function shouldIncludeRadarOpportunity(opportunity: RadarOpportunity) {
  if (opportunity.lane === "bid_now") return opportunity.score >= 45;
  if (opportunity.lane === "partner_path") return opportunity.score >= 50;
  if (opportunity.lane === "capture_ahead") return opportunity.score >= 45;
  if (opportunity.lane === "market_watch") return opportunity.score >= 40;
  return opportunity.evidence.matchedAdjacentKeywords.length > 0 && opportunity.score >= 28;
}

function classifyLane({
  input,
  hasDirectFood,
  directOperatingFood,
  matchedContext,
  matchedHeadlineContext,
  matchedAdjacent,
}: {
  input: RadarInput;
  hasDirectFood: boolean;
  directOperatingFood: boolean;
  matchedContext: string[];
  matchedHeadlineContext: string[];
  matchedAdjacent: string[];
}): RadarLane {
  if (input.kind === "forecast") return "capture_ahead";
  if (input.kind === "passport_release" && matchedContext.length > 0) return "partner_path";
  if (input.kind === "solicitation" && matchedAdjacent.length > 0 && !directOperatingFood) return "adjacent";
  if (input.kind === "solicitation" && (hasDirectFood || directOperatingFood)) return "bid_now";
  if (input.kind === "award" && matchedContext.length > 0 && !hasDirectFood) return "partner_path";
  if (input.kind === "award" && hasDirectFood) return "market_watch";
  if (input.status === "responses_received") return "market_watch";
  if (matchedAdjacent.length > 0) return "adjacent";
  if (input.kind === "solicitation" && matchedHeadlineContext.length > 0) return "partner_path";
  return "adjacent";
}

function classifyPriority(
  input: RadarInput,
  lane: RadarLane,
  score: number,
  daysUntilDue: number | null,
  daysUntilStart: number | null,
): RadarPriority {
  if (lane === "bid_now" && daysUntilDue != null && daysUntilDue >= 0 && daysUntilDue <= 30 && score >= 70) return "critical";
  if (lane === "bid_now" && score >= 70) return "high";
  if (input.status === "released_no_deadline" && score >= 60) return "high";
  if (lane === "capture_ahead" && daysUntilStart != null && daysUntilStart <= 365 && score >= 60) return "high";
  if (lane === "partner_path" && score >= 65) return "high";
  if (score >= 50) return "medium";
  return "low";
}

function classifyConfidence(
  hasDirectFood: boolean,
  directOperatingFood: boolean,
  matchedContext: string[],
  lane: RadarLane,
): RadarConfidence {
  if (lane === "adjacent") return "low";
  if (hasDirectFood || directOperatingFood) return "high";
  if (lane === "partner_path" && matchedContext.length > 0) return "medium";
  return "low";
}

function buildDirectEvidence(
  input: RadarInput,
  matchedDirect: string[],
  matchedSupply: string[],
  matchedAdjacent: string[],
) {
  const evidence: string[] = [];
  const foodTerms = unique([...matchedDirect, ...matchedSupply]);
  if (foodTerms.length > 0) evidence.push(`Official scope contains: ${foodTerms.join(", ")}.`);
  if (matchedAdjacent.length > 0) evidence.push(`Official scope contains adjacent facility/equipment terms: ${matchedAdjacent.join(", ")}.`);
  if (input.dueAt) evidence.push(`Official response deadline date: ${input.dueAt.slice(0, 10)}.`);
  if (input.incumbentVendor) evidence.push(`Official notice names ${input.incumbentVendor} as the awarded or incumbent vendor.`);
  if (input.amount != null) evidence.push(`Official notice amount: $${Math.round(input.amount).toLocaleString("en-US")}.`);
  return evidence;
}

function buildInferences(input: RadarInput, lane: RadarLane, matchedContext: string[]) {
  const inferences: string[] = [];
  if (lane === "partner_path") {
    inferences.push(
      "Meal service may be part of the operating model, but the source notice does not prove that food is separately subcontracted.",
    );
  }
  if (input.status === "released_no_deadline") {
    inferences.push("The opportunity is released in PASSPort, but the buyer has not supplied a public deadline; verify inside PASSPort.");
  }
  if (input.kind === "forecast") {
    inferences.push("The procurement plan is a forecast, not a released solicitation; scope and timing can change.");
  }
  if (matchedContext.length > 0 && input.incumbentVendor) {
    inferences.push("The named provider is a relationship target for food-service partnership research, not a confirmed food buyer.");
  }
  return inferences;
}

function recommendedAction(input: RadarInput, lane: RadarLane, daysUntilDue: number | null) {
  if (lane === "bid_now") {
    if (daysUntilDue != null && daysUntilDue <= 14) return "Run a same-day go/no-go review, download the solicitation, and confirm submission requirements.";
    return "Download the solicitation, assign a capture owner, and complete a go/no-go review this week.";
  }
  if (lane === "partner_path") {
    if (input.incumbentVendor) return `Research ${input.incumbentVendor}'s food-service model and request a prime-partner conversation.`;
    return "Identify likely prime bidders and position Rethink Food as the meal-service operating partner.";
  }
  if (lane === "capture_ahead") return "Build the bid calendar now, verify the forecast monthly, and prepare the capability and pricing inputs.";
  if (lane === "market_watch") return "Track the award or incumbent, record the likely rebid cycle, and prepare an early relationship path.";
  return "Qualify whether the scope fits Rethink Food directly or should be referred to an equipment/facilities partner.";
}

function recommendedTargetRole(input: RadarInput, lane: RadarLane) {
  if (lane === "bid_now") return input.contact ? "Official solicitation contact" : "Agency procurement lead";
  if (lane === "partner_path" && input.incumbentVendor) return "COO / Chief Program Officer / Food Services Lead";
  if (lane === "partner_path") return "Prospective prime COO / Shelter Operations Lead";
  if (lane === "capture_ahead") return "Agency procurement lead / Program executive";
  if (lane === "market_watch") return "Incumbent COO / Procurement Lead";
  return "Facilities or food-service operations lead";
}

function matches(haystack: string, keywords: readonly string[]) {
  return keywords.filter((keyword) => containsPhrase(haystack, keyword));
}

function containsPhrase(haystack: string, phrase: string) {
  const normalizedPhrase = normalizeText(phrase);
  if (!normalizedPhrase) return false;
  const expression = normalizedPhrase
    .split(" ")
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  return new RegExp(`(?:^|\\s)${expression}(?=\\s|$)`).test(haystack);
}

function normalizeText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function differenceInDays(value: string | null, asOf: Date) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const start = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate());
  return Math.ceil((date.getTime() - start) / 86_400_000);
}

function unique(values: string[]) {
  return Array.from(new Set(values));
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}
