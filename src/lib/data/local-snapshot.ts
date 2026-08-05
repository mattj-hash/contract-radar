import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildWorkflowMonitor, type WorkflowMonitorData } from "@/lib/agents/contract-workflow";
import type {
  ContractFilters,
  ContractListItem,
  DashboardData,
  OpportunityFilters,
  OpportunityListItem,
  OpportunityPage,
  VendorFilters,
  VendorPage,
} from "@/lib/data/queries";
import { OPPORTUNITY_PAGE_SIZE } from "@/lib/data/opportunity-pagination";
import { VENDOR_PAGE_SIZE } from "@/lib/data/vendor-pagination";
import { buildDashboardIntelligence, normalizeOpportunityTiming } from "@/lib/data/dashboard-intelligence";
import { buildVendorAggregateMap, emptyVendorAggregate } from "@/lib/data/vendor-aggregates";
import { tryParseSnapshotArtifact, type SnapshotArtifactEncoding } from "@/lib/data/snapshot-artifacts";
import type { Database } from "@/lib/database.types";

type VendorRow = Database["public"]["Tables"]["vendors"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type SubcontractRow = Database["public"]["Tables"]["subcontracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type ContactRow = Database["public"]["Tables"]["manual_contacts"]["Row"];
type OutreachRow = Database["public"]["Tables"]["outreach_packets"]["Row"];
type ProposalRow = Database["public"]["Tables"]["proposal_packets"]["Row"];
type ImportJobRow = Database["public"]["Tables"]["import_jobs"]["Row"];
type AgentRunRow = Database["public"]["Tables"]["agent_runs"]["Row"];

export type LocalSnapshot = {
  generated_at: string;
  source: "checkbook_nyc_api";
  imported_queries: Array<{
    id?: string;
    label?: string;
    status: string;
    category: string;
    purpose?: string;
    prime_vendor?: string;
    agency_code?: string;
    end_date_range?: {
      from?: string | undefined;
      to?: string | undefined;
    };
    records: number;
    truncated?: boolean;
  }>;
  import_jobs: ImportJobRow[];
  vendors: VendorRow[];
  contracts: ContractRow[];
  subcontracts: SubcontractRow[];
  opportunities: OpportunityRow[];
  manual_contacts: ContactRow[];
  outreach_packets: OutreachRow[];
  proposal_packets: ProposalRow[];
  agent_runs?: AgentRunRow[];
};

let snapshotPromise: Promise<LocalSnapshot | null> | null = null;

export function getSnapshotModeLabel() {
  return "local Checkbook snapshot";
}

export async function loadLocalSnapshot() {
  snapshotPromise ??= readSnapshot();
  return snapshotPromise;
}

export async function getSnapshotDashboardData(): Promise<DashboardData> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    const intelligence = buildDashboardIntelligence([]);

    return {
      hasSupabase: false,
      dataMode: "empty",
      snapshotGeneratedAt: null,
      importedQueryLabel: null,
      contractsImported: 0,
      highPriorityOpportunities: 0,
      expiring90: 0,
      expiring180: 0,
      needingContactResearch: 0,
      outreachDraftsReady: 0,
      ...intelligence,
    };
  }

  const dashboardOpportunities = attachSnapshotContractsAndContacts(snapshot, snapshot.opportunities);
  const intelligence = buildDashboardIntelligence(dashboardOpportunities);

  return {
    hasSupabase: false,
    dataMode: "snapshot",
    snapshotGeneratedAt: snapshot.generated_at,
    importedQueryLabel: `Checkbook-only snapshot with ${snapshot.contracts.length} normalized contracts`,
    contractsImported: snapshot.contracts.length,
    highPriorityOpportunities: dashboardOpportunities.filter((opportunity) => opportunity.priority === "high").length,
    expiring90: dashboardOpportunities.filter(
      (opportunity) => opportunity.days_until_end != null && opportunity.days_until_end >= 0 && opportunity.days_until_end <= 90,
    ).length,
    expiring180: dashboardOpportunities.filter(
      (opportunity) => opportunity.days_until_end != null && opportunity.days_until_end >= 0 && opportunity.days_until_end <= 180,
    ).length,
    needingContactResearch: dashboardOpportunities.filter((opportunity) => opportunity.contactCount === 0).length,
    outreachDraftsReady: snapshot.outreach_packets.filter((packet) => packet.status === "draft").length,
    ...intelligence,
  };
}

export async function getSnapshotImportHistory() {
  const snapshot = await loadLocalSnapshot();
  return snapshot?.import_jobs ?? [];
}

export async function getSnapshotWorkflowMonitorData(): Promise<WorkflowMonitorData> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    return buildWorkflowMonitor({
      dataMode: "empty",
      writable: false,
      importJobs: [],
      contracts: [],
      opportunities: [],
      manualContacts: [],
      outreachPackets: [],
      proposalPackets: [],
      agentRuns: [],
    });
  }

  return buildWorkflowMonitor({
    dataMode: "snapshot",
    writable: false,
    snapshotGeneratedAt: snapshot.generated_at,
    importedQueries: snapshot.imported_queries,
    importJobs: snapshot.import_jobs,
    contracts: snapshot.contracts,
    opportunities: refreshSnapshotOpportunities(snapshot),
    manualContacts: snapshot.manual_contacts,
    outreachPackets: snapshot.outreach_packets,
    proposalPackets: snapshot.proposal_packets,
    agentRuns: snapshot.agent_runs ?? [],
  });
}

export async function getSnapshotContracts(filters: ContractFilters): Promise<ContractListItem[]> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    return [];
  }

  const opportunities = new Map(
    snapshot.opportunities
      .filter((opportunity) => opportunity.contract_id)
      .map((opportunity) => {
        const contract = snapshot.contracts.find((item) => item.id === opportunity.contract_id);
        return [opportunity.contract_id, normalizeOpportunityTiming(opportunity, contract?.end_date ?? null)];
      }),
  );

  return snapshot.contracts
    .filter((contract) => matchesContractFilters(contract, opportunities.get(contract.id) ?? null, filters))
    .toSorted((left, right) => compareDates(left.end_date, right.end_date))
    .slice(0, 300)
    .map((contract) => ({
      ...contract,
      opportunity: opportunities.get(contract.id) ?? null,
    }));
}

export async function getSnapshotContractDetail(id: string) {
  const snapshot = await loadLocalSnapshot();
  const contract = snapshot?.contracts.find((item) => item.id === id);
  if (!snapshot || !contract) {
    return null;
  }

  return {
    contract,
    subcontracts: snapshot.subcontracts.filter((subcontract) => subcontract.contract_id === contract.id),
    opportunities: snapshot.opportunities
      .filter((opportunity) => opportunity.contract_id === contract.id)
      .map((opportunity) => normalizeOpportunityTiming(opportunity, contract.end_date))
      .toSorted((left, right) => right.fit_score - left.fit_score),
  };
}

export async function getSnapshotVendors(filters: VendorFilters = {}): Promise<VendorPage> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    return { items: [], total: 0, page: 1, pageSize: VENDOR_PAGE_SIZE };
  }

  const aggregates = buildVendorAggregateMap(
    snapshot.vendors.map((vendor) => vendor.id),
    snapshot.contracts,
    snapshot.subcontracts,
    snapshot.opportunities,
  );
  const matching = snapshot.vendors
    .map((vendor) => {
      return {
        ...vendor,
        ...(aggregates.get(vendor.id) ?? emptyVendorAggregate()),
      };
    })
    .filter((vendor) => vendor.totalContracts > 0 || vendor.subvendorCount > 0)
    .filter((vendor) => !filters.query || includes(vendor.display_name, filters.query))
    .toSorted((left, right) => right.highScoreOpportunities - left.highScoreOpportunities || right.totalContracts - left.totalContracts);
  const page = Math.max(1, filters.page ?? 1);
  const from = (page - 1) * VENDOR_PAGE_SIZE;

  return {
    items: matching.slice(from, from + VENDOR_PAGE_SIZE),
    total: matching.length,
    page,
    pageSize: VENDOR_PAGE_SIZE,
  };
}

export async function getSnapshotVendorDetail(id: string) {
  const snapshot = await loadLocalSnapshot();
  const vendor = snapshot?.vendors.find((item) => item.id === id);
  if (!snapshot || !vendor) {
    return null;
  }

  return {
    vendor,
    primeContracts: snapshot.contracts.filter((contract) => contract.prime_vendor_id === id),
    subcontracts: snapshot.subcontracts.filter((subcontract) => subcontract.sub_vendor_id === id),
    opportunities: snapshot.opportunities
      .filter((opportunity) => opportunity.prime_vendor_id === id)
      .map((opportunity) => {
        const contract = opportunity.contract_id
          ? snapshot.contracts.find((item) => item.id === opportunity.contract_id)
          : null;
        return normalizeOpportunityTiming(opportunity, contract?.end_date ?? null);
      }),
    contacts: snapshot.manual_contacts.filter((contact) => contact.vendor_id === id),
  };
}

export async function getSnapshotOpportunities(filters: OpportunityFilters = {}): Promise<OpportunityPage> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    return { items: [], total: 0, page: 1, pageSize: OPPORTUNITY_PAGE_SIZE };
  }

  const page = Math.max(1, filters.page ?? 1);
  const matching = attachSnapshotContractsAndContacts(snapshot, snapshot.opportunities)
    .filter((opportunity) => !filters.status || opportunity.status === filters.status)
    .filter((opportunity) => !filters.priority || opportunity.priority === filters.priority)
    .filter(
      (opportunity) =>
        typeof filters.minScore !== "number" || opportunity.fit_score >= filters.minScore,
    )
    .toSorted(
      (left, right) =>
        right.fit_score - left.fit_score || right.updated_at.localeCompare(left.updated_at),
    );
  const from = (page - 1) * OPPORTUNITY_PAGE_SIZE;

  return {
    items: matching.slice(from, from + OPPORTUNITY_PAGE_SIZE),
    total: matching.length,
    page,
    pageSize: OPPORTUNITY_PAGE_SIZE,
  };
}

export async function getSnapshotOpportunityDetail(id: string) {
  const snapshot = await loadLocalSnapshot();
  const rawOpportunity = snapshot?.opportunities.find((item) => item.id === id);
  if (!snapshot || !rawOpportunity) {
    return null;
  }

  const contract = rawOpportunity.contract_id
    ? snapshot.contracts.find((item) => item.id === rawOpportunity.contract_id) ?? null
    : null;
  const opportunity = normalizeOpportunityTiming(rawOpportunity, contract?.end_date ?? null);
  const vendorId = opportunity.prime_vendor_id;

  return {
    opportunity,
    contract,
    subcontracts: contract ? snapshot.subcontracts.filter((subcontract) => subcontract.contract_id === contract.id) : [],
    contacts: vendorId ? snapshot.manual_contacts.filter((contact) => contact.vendor_id === vendorId) : [],
    outreachPackets: snapshot.outreach_packets.filter((packet) => packet.opportunity_id === opportunity.id),
    proposalPackets: snapshot.proposal_packets.filter((packet) => packet.opportunity_id === opportunity.id),
  };
}

export async function getSnapshotOutreachPacket(id: string) {
  const snapshot = await loadLocalSnapshot();
  return snapshot?.outreach_packets.find((packet) => packet.id === id) ?? null;
}

export async function getSnapshotProposalPacket(id: string) {
  const snapshot = await loadLocalSnapshot();
  return snapshot?.proposal_packets.find((packet) => packet.id === id) ?? null;
}

function attachSnapshotContractsAndContacts(snapshot: LocalSnapshot, opportunities: OpportunityRow[]): OpportunityListItem[] {
  const contracts = new Map(snapshot.contracts.map((contract) => [contract.id, contract]));

  return opportunities.map((opportunity) => {
    const contract = opportunity.contract_id ? contracts.get(opportunity.contract_id) ?? null : null;
    return {
      ...normalizeOpportunityTiming(opportunity, contract?.end_date ?? null),
      contract,
      contactCount: snapshot.manual_contacts.filter((contact) => contact.vendor_id === opportunity.prime_vendor_id).length,
    };
  });
}

async function readSnapshot() {
  const directory = join(process.cwd(), "data");
  const candidates: Array<{ path: string; encoding: SnapshotArtifactEncoding }> = [
    { path: join(directory, "checkbook-snapshot.json.gz"), encoding: "gzip" },
    { path: join(directory, "checkbook-snapshot.json"), encoding: "json" },
  ];

  for (const candidate of candidates) {
    try {
      const parsed = tryParseSnapshotArtifact(await readFile(candidate.path), candidate.encoding);
      if (isLocalSnapshot(parsed)) {
        return parsed;
      }
    } catch {
      // A corrupt or missing gzip artifact must not block a locally generated JSON fallback.
    }
  }
  return null;
}

function isLocalSnapshot(value: unknown): value is LocalSnapshot {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value["source"] === "checkbook_nyc_api" &&
    typeof value["generated_at"] === "string" &&
    Array.isArray(value["imported_queries"]) &&
    Array.isArray(value["import_jobs"]) &&
    Array.isArray(value["vendors"]) &&
    Array.isArray(value["contracts"]) &&
    Array.isArray(value["subcontracts"]) &&
    Array.isArray(value["opportunities"]) &&
    Array.isArray(value["manual_contacts"]) &&
    Array.isArray(value["outreach_packets"]) &&
    Array.isArray(value["proposal_packets"]) &&
    (value["agent_runs"] === undefined || Array.isArray(value["agent_runs"]))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matchesContractFilters(
  contract: ContractRow,
  opportunity: OpportunityRow | null,
  filters: ContractFilters,
) {
  if (filters.keyword && !includes(contract.purpose, filters.keyword)) {
    return false;
  }
  if (filters.agency && !includes(contract.contracting_agency, filters.agency)) {
    return false;
  }
  if (filters.primeVendor && !includes(contract.prime_vendor_name, filters.primeVendor)) {
    return false;
  }
  if (filters.endFrom && (!contract.end_date || contract.end_date < filters.endFrom)) {
    return false;
  }
  if (filters.endTo && (!contract.end_date || contract.end_date > filters.endTo)) {
    return false;
  }
  if (typeof filters.amountFrom === "number" && (contract.current_amount == null || contract.current_amount < filters.amountFrom)) {
    return false;
  }
  if (typeof filters.amountTo === "number" && (contract.current_amount == null || contract.current_amount > filters.amountTo)) {
    return false;
  }
  if (typeof filters.includesSubvendors === "boolean" && contract.includes_subvendors !== filters.includesSubvendors) {
    return false;
  }
  if (typeof filters.minScore === "number" && (opportunity == null || opportunity.fit_score < filters.minScore)) {
    return false;
  }
  if (typeof filters.maxScore === "number" && (opportunity == null || opportunity.fit_score > filters.maxScore)) {
    return false;
  }

  return true;
}

function includes(value: string | null, needle: string) {
  return (value ?? "").toLowerCase().includes(needle.toLowerCase());
}

function compareDates(left: string | null, right: string | null) {
  if (!left && !right) {
    return 0;
  }
  if (!left) {
    return 1;
  }
  if (!right) {
    return -1;
  }
  return left.localeCompare(right);
}

function refreshSnapshotOpportunities(snapshot: LocalSnapshot) {
  const contracts = new Map(snapshot.contracts.map((contract) => [contract.id, contract]));
  return snapshot.opportunities.map((opportunity) =>
    normalizeOpportunityTiming(
      opportunity,
      opportunity.contract_id ? contracts.get(opportunity.contract_id)?.end_date ?? null : null,
    ),
  );
}
