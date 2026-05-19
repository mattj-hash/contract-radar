import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ContractFilters, ContractListItem, DashboardData, OpportunityListItem, VendorListItem } from "@/lib/data/queries";
import { buildDashboardIntelligence, normalizeOpportunityTiming } from "@/lib/data/dashboard-intelligence";
import type { Database } from "@/lib/database.types";

type VendorRow = Database["public"]["Tables"]["vendors"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type SubcontractRow = Database["public"]["Tables"]["subcontracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];
type ContactRow = Database["public"]["Tables"]["manual_contacts"]["Row"];
type OutreachRow = Database["public"]["Tables"]["outreach_packets"]["Row"];
type ProposalRow = Database["public"]["Tables"]["proposal_packets"]["Row"];
type ImportJobRow = Database["public"]["Tables"]["import_jobs"]["Row"];

export type LocalSnapshot = {
  generated_at: string;
  source: "checkbook_nyc_api";
  imported_queries: Array<{
    status: string;
    category: string;
    purpose: string;
    records: number;
  }>;
  import_jobs: ImportJobRow[];
  vendors: VendorRow[];
  contracts: ContractRow[];
  subcontracts: SubcontractRow[];
  opportunities: OpportunityRow[];
  manual_contacts: ContactRow[];
  outreach_packets: OutreachRow[];
  proposal_packets: ProposalRow[];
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
    importedQueryLabel: snapshot.imported_queries
      .map((query) => `${query.status} ${query.category} purpose=${query.purpose}`)
      .join(", "),
    contractsImported: snapshot.contracts.length,
    highPriorityOpportunities: dashboardOpportunities.filter((opportunity) => opportunity.priority === "high").length,
    expiring90: dashboardOpportunities.filter(
      (opportunity) => opportunity.days_until_end != null && opportunity.days_until_end >= 0 && opportunity.days_until_end <= 90,
    ).length,
    expiring180: dashboardOpportunities.filter(
      (opportunity) => opportunity.days_until_end != null && opportunity.days_until_end >= 0 && opportunity.days_until_end <= 180,
    ).length,
    needingContactResearch: snapshot.opportunities.filter((opportunity) => opportunity.status === "contact_research").length,
    outreachDraftsReady: snapshot.outreach_packets.filter((packet) => packet.status === "draft").length,
    ...intelligence,
  };
}

export async function getSnapshotImportHistory() {
  const snapshot = await loadLocalSnapshot();
  return snapshot?.import_jobs ?? [];
}

export async function getSnapshotContracts(filters: ContractFilters): Promise<ContractListItem[]> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    return [];
  }

  const opportunities = new Map(
    snapshot.opportunities
      .filter((opportunity) => opportunity.contract_id)
      .map((opportunity) => [opportunity.contract_id, normalizeOpportunityTiming(opportunity)]),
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
      .map(normalizeOpportunityTiming)
      .toSorted((left, right) => right.fit_score - left.fit_score),
  };
}

export async function getSnapshotVendors(): Promise<VendorListItem[]> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    return [];
  }

  const today = new Date();
  return snapshot.vendors
    .map((vendor) => {
      const primeContracts = snapshot.contracts.filter((contract) => contract.prime_vendor_id === vendor.id);
      return {
        ...vendor,
        totalContracts: primeContracts.length,
        totalCurrentAmount: primeContracts.reduce((sum, contract) => sum + (contract.current_amount ?? 0), 0),
        expiringContracts: primeContracts.filter((contract) => isWithinDays(contract.end_date, today, 180)).length,
        highScoreOpportunities: snapshot.opportunities.filter(
          (opportunity) => opportunity.prime_vendor_id === vendor.id && opportunity.fit_score >= 80,
        ).length,
        subvendorCount: snapshot.subcontracts.filter((subcontract) => subcontract.sub_vendor_id === vendor.id).length,
      };
    })
    .filter((vendor) => vendor.totalContracts > 0 || vendor.subvendorCount > 0)
    .toSorted((left, right) => right.highScoreOpportunities - left.highScoreOpportunities || right.totalContracts - left.totalContracts);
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
    opportunities: snapshot.opportunities.filter((opportunity) => opportunity.prime_vendor_id === id).map(normalizeOpportunityTiming),
    contacts: snapshot.manual_contacts.filter((contact) => contact.vendor_id === id),
  };
}

export async function getSnapshotOpportunities(): Promise<OpportunityListItem[]> {
  const snapshot = await loadLocalSnapshot();
  if (!snapshot) {
    return [];
  }

  return attachSnapshotContractsAndContacts(
    snapshot,
    snapshot.opportunities.toSorted((left, right) => right.fit_score - left.fit_score),
  );
}

export async function getSnapshotOpportunityDetail(id: string) {
  const snapshot = await loadLocalSnapshot();
  const rawOpportunity = snapshot?.opportunities.find((item) => item.id === id);
  if (!snapshot || !rawOpportunity) {
    return null;
  }

  const opportunity = normalizeOpportunityTiming(rawOpportunity);
  const contract = opportunity.contract_id ? snapshot.contracts.find((item) => item.id === opportunity.contract_id) ?? null : null;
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

  return opportunities.map((opportunity) => ({
    ...normalizeOpportunityTiming(opportunity),
    contract: opportunity.contract_id ? contracts.get(opportunity.contract_id) ?? null : null,
    contactCount: snapshot.manual_contacts.filter((contact) => contact.vendor_id === opportunity.prime_vendor_id).length,
  }));
}

async function readSnapshot() {
  try {
    const text = await readFile(join(process.cwd(), "data", "checkbook-snapshot.json"), "utf8");
    return JSON.parse(text) as LocalSnapshot;
  } catch {
    return null;
  }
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

function isWithinDays(date: string | null, today: Date, days: number) {
  if (!date) {
    return false;
  }

  const end = new Date(`${date}T00:00:00`);
  if (Number.isNaN(end.getTime())) {
    return false;
  }

  const diff = Math.ceil((end.getTime() - today.getTime()) / 86_400_000);
  return diff >= 0 && diff <= days;
}
