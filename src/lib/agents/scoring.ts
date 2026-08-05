export const foodKeywords = [
  "food",
  "foods",
  "meal",
  "meals",
  "catering",
  "caterer",
  "nutrition",
  "breakfast",
  "lunch",
  "dinner",
  "prepared meal",
  "prepared meals",
  "emergency feeding",
  "feeding",
  "congregate",
  "home delivered",
  "cafeteria",
  "kitchen",
  "snack",
  "beverage",
] as const;

export const shelterKeywords = [
  "shelter",
  "sanctuary",
  "homeless",
  "homelessness",
  "family shelter",
  "transitional housing",
  "residential",
  "herrc",
  "respite",
  "asylum",
  "migrant",
  "emergency housing",
  "hotel",
  "reentry",
  "supportive housing",
  "youth facility",
  "older adult",
  "senior center",
  "runaway",
  "domestic violence",
  "safe haven",
  "stabilization bed",
] as const;

// This narrow negative signal prevents obvious construction and repair rows from
// being promoted solely because they mention a shelter or target agency.
export const infrastructureKeywords = [
  "architecture",
  "architect",
  "boiler",
  "construction",
  "electrical",
  "elevator",
  "engineering",
  "heating",
  "hvac",
  "maintenance",
  "plumbing",
  "renovation",
  "repair",
  "roof",
] as const;

export const targetAgencies = [
  "DEPARTMENT OF HOMELESS SERVICES",
  "DEPARTMENT OF SOCIAL SERVICES",
  "HOUSING PRESERVATION AND DEVELOPMENT",
  "HEALTH AND HOSPITALS CORPORATION",
  "DEPARTMENT OF EMERGENCY MANAGEMENT",
  "DEPARTMENT FOR THE AGING",
  "ADMINISTRATION FOR CHILDREN'S SERVICES",
  "DEPARTMENT OF HEALTH AND MENTAL HYGIENE",
  "DEPARTMENT OF YOUTH AND COMMUNITY DEVELOPMENT",
  "DEPARTMENT OF CORRECTION",
  "OFFICE OF CRIMINAL JUSTICE",
] as const;

export type OpportunityType =
  | "Direct Food Contract"
  | "Known Food Subvendor Present"
  | "Likely Food Subcontract"
  | "Incumbent Replacement Watch"
  | "Prime Relationship Target"
  | "Ignore";

export type ExpirationStage =
  | "expired_recently"
  | "urgent"
  | "capture"
  | "outreach"
  | "warm_path"
  | "research"
  | "watch"
  | "unknown";

export type Priority = "high" | "medium" | "low";

export type ScoreEvidence = {
  matchedFoodKeywords: string[];
  matchedShelterKeywords: string[];
  matchedInfrastructureKeywords: string[];
  agencySignal: boolean;
  subvendorSignal: boolean;
  endDateSignal: boolean;
  amountSignal: boolean;
  infrastructureSignal: boolean;
  directEvidence: string[];
  inferences: string[];
};

export type ScorableSubcontract = {
  sub_vendor_name: string | null;
  sub_contract_purpose: string | null;
};

export type ScorableContract = {
  id?: string;
  source_contract_id: string;
  prime_vendor_name: string;
  contracting_agency: string | null;
  purpose: string | null;
  expense_category: string | null;
  award_method: string | null;
  contract_type: string | null;
  current_amount: number | null;
  end_date: string | null;
  includes_subvendors: boolean;
  subcontracts: ScorableSubcontract[];
};

export type ScoreResult = {
  fitScore: number;
  foodProbability: number;
  opportunityType: OpportunityType;
  expirationStage: ExpirationStage;
  daysUntilEnd: number | null;
  evidence: ScoreEvidence;
  recommendedAction: string;
  recommendedTargetRole: string | null;
  priority: Priority;
};

const cycleKeywords = ["emergency", "rfp", "renewal", "amendment", "requirements"] as const;

export function scoreContract(contract: ScorableContract, today = new Date()): ScoreResult {
  const primePurpose = contract.purpose ?? "";
  const subPurposeText = contract.subcontracts.map((subcontract) => subcontract.sub_contract_purpose ?? "").join(" ");
  const classificationText = [
    primePurpose,
    contract.expense_category,
    contract.award_method,
    contract.contract_type,
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  const matchedPrimeFoodKeywords = findKeywords(primePurpose, foodKeywords);
  const matchedSubFoodKeywords = findKeywords(subPurposeText, foodKeywords);
  const matchedFoodKeywords = uniqueStrings([...matchedPrimeFoodKeywords, ...matchedSubFoodKeywords]);
  const matchedShelterKeywords = findKeywords(primePurpose, shelterKeywords);
  const matchedInfrastructureKeywords = findKeywords(classificationText, infrastructureKeywords);
  const directFoodSignal = matchedPrimeFoodKeywords.length > 0;
  const foodSubvendorSignal = matchedSubFoodKeywords.length > 0;
  const shelterSignal = matchedShelterKeywords.length > 0;
  const infrastructureSignal =
    matchedInfrastructureKeywords.length > 0 && !directFoodSignal && !foodSubvendorSignal;
  const agencyName = (contract.contracting_agency ?? "").trim().toUpperCase();
  const agencySignal = targetAgencies.some((agency) => agency === agencyName);
  const amountSignal = (contract.current_amount ?? 0) >= 1_000_000;
  const daysUntilEnd = calculateDaysUntilEnd(contract.end_date, today);
  const expirationStage = classifyExpirationStage(daysUntilEnd);
  const endDateSignal = daysUntilEnd != null && daysUntilEnd >= 0 && daysUntilEnd <= 548;
  const cycleSignal = findKeywords(classificationText, cycleKeywords).length > 0;

  let score = 0;
  const directEvidence: string[] = [];
  const inferences: string[] = [];

  if (directFoodSignal) {
    score += 25;
    directEvidence.push("Prime contract purpose contains direct food-service language.");
  }

  if (shelterSignal) {
    score += 20;
    directEvidence.push("Prime contract purpose contains shelter, residential, or emergency housing language.");
  }

  if (agencySignal) {
    score += 15;
    directEvidence.push("Contracting agency is a target human-services agency.");
  }

  if (endDateSignal) {
    score += 15;
    directEvidence.push("Contract end date is within 18 months.");
  }

  if (daysUntilEnd != null && daysUntilEnd >= 0 && daysUntilEnd <= 274) {
    score += 10;
    directEvidence.push("Contract end date is within 9 months.");
  }

  if (amountSignal) {
    score += 10;
    directEvidence.push("Current contract amount is at least $1,000,000.");
  }

  if (contract.includes_subvendors) {
    score += 10;
    directEvidence.push("Checkbook indicates the contract includes subvendors.");
  }

  if (foodSubvendorSignal) {
    score += 15;
    directEvidence.push("Visible subvendor purpose contains direct food-service language.");
  }

  if (shelterSignal && !foodSubvendorSignal) {
    score += 10;
    inferences.push(
      "Shelter or residential scope has no visible food subvendor, so food may be self-operated or hidden from Checkbook.",
    );
  }

  if (cycleSignal) {
    score += 5;
    directEvidence.push(
      "Award method, category, type, or purpose suggests an emergency, RFP, renewal, amendment, or requirements cycle.",
    );
  }

  if (infrastructureSignal) {
    score -= 35;
    inferences.push("Construction, engineering, maintenance, or repair language weakens food-service fit.");
  }

  const fitScore = Math.max(0, Math.min(score, 100));
  const opportunityType = classifyOpportunityType({
    directFoodSignal,
    foodSubvendorSignal,
    shelterSignal,
    infrastructureSignal,
    includesSubvendors: contract.includes_subvendors,
    amountSignal,
    fitScore,
    daysUntilEnd,
  });
  const foodProbability = classifyFoodProbability({
    directFoodSignal,
    foodSubvendorSignal,
    shelterSignal,
    infrastructureSignal,
    includesSubvendors: contract.includes_subvendors,
    amountSignal,
    daysUntilEnd,
    fitScore,
  });
  const priority = classifyPriority(fitScore, expirationStage);

  return {
    fitScore,
    foodProbability,
    opportunityType,
    expirationStage,
    daysUntilEnd,
    evidence: {
      matchedFoodKeywords,
      matchedShelterKeywords,
      matchedInfrastructureKeywords,
      agencySignal,
      subvendorSignal: contract.includes_subvendors || contract.subcontracts.length > 0,
      endDateSignal,
      amountSignal,
      infrastructureSignal,
      directEvidence,
      inferences,
    },
    recommendedAction: recommendedAction(opportunityType, expirationStage),
    recommendedTargetRole: recommendedTargetRole(opportunityType),
    priority,
  };
}

export function calculateDaysUntilEnd(endDate: string | null, today = new Date()) {
  if (!endDate) {
    return null;
  }

  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(end.getTime())) {
    return null;
  }

  const baseline = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  return Math.ceil((end.getTime() - baseline.getTime()) / 86_400_000);
}

export function classifyExpirationStage(daysUntilEnd: number | null): ExpirationStage {
  if (daysUntilEnd == null) {
    return "unknown";
  }

  if (daysUntilEnd < 0 && daysUntilEnd >= -180) {
    return "expired_recently";
  }

  if (daysUntilEnd < 0) {
    return "watch";
  }

  if (daysUntilEnd <= 90) {
    return "urgent";
  }

  if (daysUntilEnd <= 180) {
    return "capture";
  }

  if (daysUntilEnd <= 270) {
    return "outreach";
  }

  if (daysUntilEnd <= 365) {
    return "warm_path";
  }

  if (daysUntilEnd <= 540) {
    return "research";
  }

  return "watch";
}

export function classifyPriority(score: number, stage: ExpirationStage): Priority {
  if (score >= 80 || ((stage === "urgent" || stage === "capture") && score >= 60)) {
    return "high";
  }

  if (score >= 50) {
    return "medium";
  }

  return "low";
}

function classifyOpportunityType(input: {
  directFoodSignal: boolean;
  foodSubvendorSignal: boolean;
  shelterSignal: boolean;
  infrastructureSignal: boolean;
  includesSubvendors: boolean;
  amountSignal: boolean;
  fitScore: number;
  daysUntilEnd: number | null;
}): OpportunityType {
  if (input.infrastructureSignal) {
    return "Ignore";
  }

  if (input.fitScore < 40) {
    return "Ignore";
  }

  if (input.directFoodSignal) {
    return "Direct Food Contract";
  }

  if (
    input.foodSubvendorSignal &&
    input.daysUntilEnd != null &&
    input.daysUntilEnd >= 0 &&
    input.daysUntilEnd <= 365
  ) {
    return "Incumbent Replacement Watch";
  }

  if (input.foodSubvendorSignal) {
    return "Known Food Subvendor Present";
  }

  if (input.shelterSignal && (input.includesSubvendors || input.amountSignal)) {
    return "Likely Food Subcontract";
  }

  if (
    input.shelterSignal &&
    input.daysUntilEnd != null &&
    input.daysUntilEnd >= 0 &&
    input.daysUntilEnd <= 548
  ) {
    return "Prime Relationship Target";
  }

  return "Ignore";
}

function classifyFoodProbability(input: {
  directFoodSignal: boolean;
  foodSubvendorSignal: boolean;
  shelterSignal: boolean;
  infrastructureSignal: boolean;
  includesSubvendors: boolean;
  amountSignal: boolean;
  daysUntilEnd: number | null;
  fitScore: number;
}) {
  if (input.infrastructureSignal) {
    return 10;
  }

  if (input.directFoodSignal || input.foodSubvendorSignal) {
    return Math.max(80, Math.min(95, input.fitScore));
  }

  if (input.shelterSignal && input.includesSubvendors) {
    return 70;
  }

  if (
    input.shelterSignal &&
    input.amountSignal &&
    input.daysUntilEnd != null &&
    input.daysUntilEnd >= 0 &&
    input.daysUntilEnd <= 548
  ) {
    return 55;
  }

  if (input.fitScore >= 40) {
    return 35;
  }

  return 10;
}

function recommendedTargetRole(type: OpportunityType) {
  switch (type) {
    case "Direct Food Contract":
      return "Procurement Lead or Contracting Officer";
    case "Known Food Subvendor Present":
      return "COO or Director of Food Services";
    case "Likely Food Subcontract":
      return "COO / Chief Program Officer / Shelter Operations Lead";
    case "Prime Relationship Target":
      return "COO / Chief Program Officer / Procurement Lead";
    case "Incumbent Replacement Watch":
      return "COO / Procurement Lead / Program Executive";
    case "Ignore":
      return null;
  }
}

function recommendedAction(type: OpportunityType, stage: ExpirationStage) {
  if (type === "Ignore") {
    return "Keep out of the active pipeline unless new manual evidence changes the fit.";
  }

  if (stage === "urgent" || stage === "capture" || stage === "expired_recently") {
    return "Review evidence, add a verified manual contact, and prepare human-approved outreach this week.";
  }

  if (stage === "outreach" || stage === "warm_path") {
    return "Start relationship outreach and monitor for renewal or rebid signals.";
  }

  return "Track on the watchlist and revisit as the contract moves closer to expiration.";
}

function findKeywords(text: string, keywords: readonly string[]) {
  const normalized = text.toLowerCase();
  return keywords.filter((keyword) => normalized.includes(keyword));
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values));
}
