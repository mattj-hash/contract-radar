import { createHash } from "node:crypto";
import { join } from "node:path";
import {
  createContractSourceHash,
  createSubcontractSourceHash,
  fetchContractsPage,
  getCheckbookField,
  parseCheckbookAmount,
  parseCheckbookBoolean,
  parseCheckbookDate,
  type CheckbookRecord,
  type RangeParam,
} from "@/lib/checkbook/client";
import { formatCheckbookEndDateRange, parseCheckbookEndDateRange } from "@/lib/checkbook/date-range";
import { normalizeVendorName } from "@/lib/checkbook/normalize";
import { buildOutreachPacket } from "@/lib/packets/outreach-template";
import { buildProposalPacket } from "@/lib/packets/proposal-template";
import { scoreContract } from "@/lib/agents/scoring";
import type { Database, Json } from "@/lib/database.types";
import { writeSnapshotArtifacts } from "@/lib/data/snapshot-artifacts";
import { selectPacketOpportunities } from "@/lib/data/packet-selection";

type VendorRow = Database["public"]["Tables"]["vendors"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type SubcontractRow = Database["public"]["Tables"]["subcontracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type ImportJobRow = Database["public"]["Tables"]["import_jobs"]["Row"];
type OutreachInsert = Database["public"]["Tables"]["outreach_packets"]["Row"];
type ProposalInsert = Database["public"]["Tables"]["proposal_packets"]["Row"];

type SnapshotQuery = {
  id: string;
  label: string;
  status: "registered" | "pending";
  category: "expense" | "revenue" | "all";
  purpose: string;
  end_date_range?: RangeParam;
};

const purposeTerms = (
  process.env["CHECKBOOK_PURPOSE_TERMS"] ??
  "food,meal,catering,nutrition,prepared meal,emergency feeding,home delivered,congregate,shelter,residential,senior center,older adult"
)
  .split(",")
  .map((term) => term.trim().toLowerCase())
  .filter(Boolean);

const statuses = (process.env["CHECKBOOK_STATUSES"] ?? "registered")
  .split(",")
  .map((status) => status.trim().toLowerCase())
  .map(normalizeStatus)
  .filter((status): status is NonNullable<typeof status> => status != null);
const category = normalizeCategory(process.env["CHECKBOOK_CATEGORY"] ?? "expense") ?? "expense";
const maxRecords = Math.min(parsePositiveInt(process.env["CHECKBOOK_MAX_RECORDS"], 1000), 1000);
const maxPagesPerQuery = parsePositiveInt(process.env["CHECKBOOK_MAX_PAGES_PER_QUERY"], 4);
const requestDelayMs = parseNonNegativeInt(process.env["CHECKBOOK_REQUEST_DELAY_MS"], 2500);
const endDateRange = parseCheckbookEndDateRange(
  process.env["CHECKBOOK_END_DATE_FROM"],
  process.env["CHECKBOOK_END_DATE_TO"],
);
const now = new Date().toISOString();

const vendorsByNormalizedName = new Map<string, VendorRow>();
const contractsByHash = new Map<string, ContractRow>();
const subcontractsByHash = new Map<string, SubcontractRow>();
const importedQueries: Array<SnapshotQuery & { records: number; truncated: boolean }> = [];
const importJobs: ImportJobRow[] = [];
let lastRequestStartedAt = 0;

async function main() {
  const querySpecs = buildSnapshotQueries();
  for (const query of querySpecs) {
    let recordsFrom = 1;
    let queryRecords = 0;
    let lastRequestXml = "";
    let truncated = false;
    let compatibilityFallbackUsed = false;

    for (let page = 1; page <= maxPagesPerQuery; page += 1) {
      await waitForRequestWindow();
      const result = await fetchContractsPage({
        status: query.status,
        category: query.category,
        purpose: query.purpose,
        records_from: recordsFrom,
        max_records: maxRecords,
        ...(query.end_date_range ? { end_date_range: query.end_date_range } : {}),
      });
      lastRequestXml = result.requestXml;
      compatibilityFallbackUsed ||= result.compatibilityFallbackUsed;
      queryRecords += result.records.length;

      for (const record of result.records) {
        const primeVendor = upsertVendor(record, "prime");
        const contract = upsertContract(record, primeVendor, query.status, query.category);
        const subVendorName = getCheckbookField(record, "sub_vendor");
        if (subVendorName && subVendorName !== "-") {
          const subVendor = upsertVendor(record, "sub");
          upsertSubcontract(record, contract, primeVendor, subVendor);
        }
      }

      if (result.records.length < maxRecords) {
        break;
      }

      if (page === maxPagesPerQuery) {
        truncated = true;
      }

      recordsFrom += maxRecords;
    }

    importedQueries.push({ ...query, records: queryRecords, truncated });
    importJobs.push({
      id: stableUuid(`import:${query.id}`),
      source: "checkbook_nyc_api",
      status: "succeeded",
      request_xml: lastRequestXml,
      response_record_count: queryRecords,
      records_from: 1,
      max_records: maxRecords,
      fiscal_year: null,
      status_filter: query.status,
      category_filter: query.category,
      started_at: now,
      finished_at: now,
      error_message: truncated
        ? `Offline snapshot query reached the configured ${maxPagesPerQuery}-page cap and may be incomplete.`
        : compatibilityFallbackUsed
          ? "Checkbook accepted the documented legacy response-column fallback."
          : null,
      created_at: now,
    });
    console.log(`${query.status}/${query.label}: ${queryRecords} rows${truncated ? " (page cap reached)" : ""}`);
  }

  const contracts = Array.from(contractsByHash.values());
  const subcontracts = Array.from(subcontractsByHash.values());
  const subcontractsByContract = groupSubcontracts(subcontracts);
  const opportunities = contracts
    .map((contract) => {
      const score = scoreContract({
        source_contract_id: contract.source_contract_id,
        prime_vendor_name: contract.prime_vendor_name,
        contracting_agency: contract.contracting_agency,
        purpose: contract.purpose,
        expense_category: contract.expense_category,
        award_method: contract.award_method,
        contract_type: contract.contract_type,
        current_amount: contract.current_amount,
        end_date: contract.end_date,
        includes_subvendors: contract.includes_subvendors,
        subcontracts: (subcontractsByContract.get(contract.id) ?? []).map((subcontract) => ({
          sub_vendor_name: subcontract.sub_vendor_name,
          sub_contract_purpose: subcontract.sub_contract_purpose,
        })),
      });

      if (score.opportunityType === "Ignore") {
        return null;
      }

      const opportunity: OpportunityRow = {
        id: stableUuid(`opportunity:${contract.id}`),
        contract_id: contract.id,
        prime_vendor_id: contract.prime_vendor_id,
        opportunity_type: score.opportunityType,
        status: "contact_research",
        fit_score: score.fitScore,
        food_probability: score.foodProbability,
        expiration_stage: score.expirationStage,
        days_until_end: score.daysUntilEnd,
        evidence: score.evidence as Json,
        recommended_action: score.recommendedAction,
        recommended_target_role: score.recommendedTargetRole,
        priority: score.priority,
        owner: null,
        next_step_date: null,
        created_at: now,
        updated_at: now,
      };

      return opportunity;
    })
    .filter((opportunity): opportunity is OpportunityRow => opportunity != null)
    .toSorted((left, right) => right.fit_score - left.fit_score);

  const contractsById = new Map(contracts.map((contract) => [contract.id, contract]));
  const packetOpportunities = selectPacketOpportunities(opportunities, contractsById, 75);
  const outreachPackets: OutreachInsert[] = packetOpportunities.flatMap((opportunity) => {
    const contract = opportunity.contract_id ? contractsById.get(opportunity.contract_id) : null;
    if (!contract) {
      return [];
    }
    const packet = buildOutreachPacket(opportunity, contract, null);
    return [
      {
        id: stableUuid(`outreach:${opportunity.id}`),
        opportunity_id: opportunity.id,
        contact_id: null,
        ...packet,
        created_at: now,
        updated_at: now,
      },
    ];
  });

  const proposalPackets: ProposalInsert[] = [];
  for (const opportunity of packetOpportunities.slice(0, 40)) {
    const contract = opportunity.contract_id ? contractsById.get(opportunity.contract_id) : null;
    if (!contract) {
      continue;
    }
    const packet = await buildProposalPacket(opportunity, contract);
    proposalPackets.push({
      id: stableUuid(`proposal:${opportunity.id}`),
      opportunity_id: opportunity.id,
      ...packet,
      created_at: now,
      updated_at: now,
    });
  }

  const snapshot = {
    generated_at: now,
    source: "checkbook_nyc_api" as const,
    imported_queries: importedQueries,
    import_jobs: importJobs,
    vendors: Array.from(vendorsByNormalizedName.values()).toSorted((left, right) =>
      left.display_name.localeCompare(right.display_name),
    ),
    contracts: contracts.toSorted((left, right) => (right.current_amount ?? 0) - (left.current_amount ?? 0)),
    subcontracts,
    opportunities,
    manual_contacts: [],
    outreach_packets: outreachPackets,
    proposal_packets: proposalPackets,
  };

  const artifacts = await writeSnapshotArtifacts(snapshot, join(process.cwd(), "data"));

  console.log(
    `Wrote ${snapshot.contracts.length} contracts, ${snapshot.vendors.length} vendors, ${snapshot.subcontracts.length} subcontracts, ${snapshot.opportunities.length} opportunities (${artifacts.gzipBytes} gzip bytes).`,
  );
}

function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForRequestWindow() {
  const waitMs = Math.max(0, lastRequestStartedAt + requestDelayMs - Date.now());
  if (waitMs > 0) {
    await delay(waitMs);
  }
  lastRequestStartedAt = Date.now();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

function upsertVendor(record: CheckbookRecord, kind: "prime" | "sub") {
  const nameField = kind === "prime" ? "prime_vendor" : "sub_vendor";
  const mwbeField = kind === "prime" ? "prime_vendor_mwbe_category" : "sub_vendor_mwbe_category";
  const rawName = getCheckbookField(record, nameField) ?? "Unknown vendor";
  const normalizedName = normalizeVendorName(rawName);
  const existing = vendorsByNormalizedName.get(normalizedName);
  if (existing) {
    existing.last_seen_at = now;
    return existing;
  }

  const vendor: VendorRow = {
    id: stableUuid(`vendor:${normalizedName}`),
    normalized_name: normalizedName,
    display_name: rawName.replace(/\s+/g, " ").trim(),
    mwbe_category: getCheckbookField(record, mwbeField),
    woman_owned_business: kind === "prime" ? getCheckbookField(record, "prime_woman_owned_business") : null,
    emerging_business: kind === "prime" ? getCheckbookField(record, "prime_emerging_business") : null,
    first_seen_at: now,
    last_seen_at: now,
    notes: null,
    created_at: now,
    updated_at: now,
  };

  vendorsByNormalizedName.set(normalizedName, vendor);
  return vendor;
}

function upsertContract(
  record: CheckbookRecord,
  primeVendor: VendorRow,
  status: "registered" | "pending",
  category: "expense" | "revenue" | "all",
) {
  const sourceHash = createContractSourceHash(record);
  const existing = contractsByHash.get(sourceHash);
  if (existing) {
    existing.last_seen_at = now;
    return existing;
  }

  const contract: ContractRow = {
    id: stableUuid(`contract:${sourceHash}`),
    source_contract_id: getCheckbookField(record, "prime_contract_id") ?? "UNKNOWN",
    source_contract_version: getCheckbookField(record, "prime_contract_version"),
    parent_contract_id: getCheckbookField(record, "parent_contract_id"),
    document_code: getCheckbookField(record, "document_code"),
    prime_vendor_id: primeVendor.id,
    prime_vendor_name: getCheckbookField(record, "prime_vendor") ?? primeVendor.display_name,
    contracting_agency: getCheckbookField(record, "prime_contracting_agency"),
    purpose: getCheckbookField(record, "prime_contract_purpose"),
    expense_category: getCheckbookField(record, "prime_contract_expense_category"),
    award_method: getCheckbookField(record, "prime_contract_award_method"),
    contract_type: getCheckbookField(record, "prime_contract_type"),
    industry: getCheckbookField(record, "prime_contract_industry"),
    contract_class: getCheckbookField(record, "contract_class"),
    current_amount: parseCheckbookAmount(getCheckbookField(record, "prime_contract_current_amount")),
    original_amount: parseCheckbookAmount(getCheckbookField(record, "prime_contract_original_amount")),
    spent_to_date: parseCheckbookAmount(getCheckbookField(record, "prime_vendor_spent_to_date")),
    start_date: parseCheckbookDate(getCheckbookField(record, "prime_contract_start_date")),
    end_date: parseCheckbookDate(getCheckbookField(record, "prime_contract_end_date")),
    registration_date: parseCheckbookDate(getCheckbookField(record, "mocs_registered")),
    received_date: parseCheckbookDate(getCheckbookField(record, "received_date")),
    fiscal_year: getCheckbookField(record, "year"),
    status,
    category,
    includes_subvendors: parseCheckbookBoolean(getCheckbookField(record, "contract_includes_sub_vendors")),
    raw_record: record.raw as Json,
    source_hash: sourceHash,
    first_seen_at: now,
    last_seen_at: now,
    created_at: now,
    updated_at: now,
  };

  contractsByHash.set(sourceHash, contract);
  return contract;
}

function upsertSubcontract(record: CheckbookRecord, contract: ContractRow, primeVendor: VendorRow, subVendor: VendorRow) {
  const sourceHash = createSubcontractSourceHash(record);
  if (subcontractsByHash.has(sourceHash)) {
    return;
  }

  subcontractsByHash.set(sourceHash, {
    id: stableUuid(`subcontract:${sourceHash}`),
    contract_id: contract.id,
    prime_vendor_id: primeVendor.id,
    sub_vendor_id: subVendor.id,
    sub_vendor_name: getCheckbookField(record, "sub_vendor") ?? subVendor.display_name,
    sub_contract_reference_id: getCheckbookField(record, "sub_contract_reference_id"),
    sub_contract_status: getCheckbookField(record, "sub_contract_status"),
    sub_contract_purpose: getCheckbookField(record, "sub_contract_purpose"),
    sub_contract_industry: getCheckbookField(record, "sub_contract_industry"),
    sub_contract_current_amount: parseCheckbookAmount(getCheckbookField(record, "sub_contract_current_amount")),
    sub_contract_original_amount: parseCheckbookAmount(getCheckbookField(record, "sub_contract_original_amount")),
    sub_vendor_paid_to_date: parseCheckbookAmount(getCheckbookField(record, "sub_vendor_paid_to_date")),
    sub_contract_start_date: parseCheckbookDate(getCheckbookField(record, "sub_contract_start_date")),
    sub_contract_end_date: parseCheckbookDate(getCheckbookField(record, "sub_contract_end_date")),
    sub_contract_registration_date: parseCheckbookDate(getCheckbookField(record, "sub_contract_registration_date")),
    raw_record: record.raw as Json,
    source_hash: sourceHash,
    created_at: now,
    updated_at: now,
  });
}

function groupSubcontracts(subcontracts: SubcontractRow[]) {
  const grouped = new Map<string, SubcontractRow[]>();

  for (const subcontract of subcontracts) {
    if (!subcontract.contract_id) {
      continue;
    }
    const current = grouped.get(subcontract.contract_id) ?? [];
    current.push(subcontract);
    grouped.set(subcontract.contract_id, current);
  }

  return grouped;
}

function stableUuid(input: string) {
  const hex = createHash("sha256").update(input).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function buildSnapshotQueries(): SnapshotQuery[] {
  const queries: SnapshotQuery[] = [];
  const seen = new Set<string>();
  const rangeId = endDateRange ? `${endDateRange.from ?? "open"}:${endDateRange.to ?? "open"}` : "all";
  const rangeLabel = endDateRange ? `, ${formatCheckbookEndDateRange(endDateRange)}` : "";

  for (const status of statuses.length > 0 ? statuses : (["registered"] as const)) {
    for (const purpose of purposeTerms) {
      addQuery(queries, seen, {
        id: `checkbook:${status}:${category}:${purpose}:${rangeId}`,
        label: `Checkbook purpose: ${purpose}${rangeLabel}`,
        status,
        category,
        purpose,
        ...(endDateRange ? { end_date_range: endDateRange } : {}),
      });
    }
  }

  return queries;
}

function addQuery(queries: SnapshotQuery[], seen: Set<string>, query: SnapshotQuery) {
  const key = [
    query.status,
    query.category,
    query.purpose,
    query.end_date_range?.from ?? "",
    query.end_date_range?.to ?? "",
  ].join("|");

  if (seen.has(key)) {
    return;
  }

  seen.add(key);
  queries.push(query);
}

function normalizeStatus(value: string) {
  return value === "registered" || value === "pending" ? value : null;
}

function normalizeCategory(value: string) {
  return value === "expense" || value === "revenue" || value === "all" ? value : null;
}

function parsePositiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNonNegativeInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}
