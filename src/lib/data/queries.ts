import type { Database } from "@/lib/database.types";
import {
  buildDashboardIntelligence,
  type DashboardAgencySummary,
  type DashboardCategorySummary,
  type DashboardHighlight,
  type DashboardOpportunity,
  type DashboardPrimeSummary,
  type DashboardStageSummary,
} from "@/lib/data/dashboard-intelligence";
import {
  getSnapshotContractDetail,
  getSnapshotContracts,
  getSnapshotDashboardData,
  getSnapshotImportHistory,
  getSnapshotOpportunities,
  getSnapshotOpportunityDetail,
  getSnapshotOutreachPacket,
  getSnapshotProposalPacket,
  getSnapshotVendorDetail,
  getSnapshotVendors,
} from "@/lib/data/local-snapshot";
import { getOptionalSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";

export type ContractFilters = {
  keyword?: string | undefined;
  agency?: string | undefined;
  primeVendor?: string | undefined;
  endFrom?: string | undefined;
  endTo?: string | undefined;
  amountFrom?: number | undefined;
  amountTo?: number | undefined;
  includesSubvendors?: boolean | undefined;
  minScore?: number | undefined;
  maxScore?: number | undefined;
};

export type DashboardData = {
  hasSupabase: boolean;
  dataMode: "supabase" | "snapshot" | "empty";
  snapshotGeneratedAt: string | null;
  importedQueryLabel: string | null;
  contractsImported: number;
  highPriorityOpportunities: number;
  expiring90: number;
  expiring180: number;
  needingContactResearch: number;
  outreachDraftsReady: number;
  topOpportunities: OpportunityListItem[];
  commandQueue: OpportunityListItem[];
  captureStages: DashboardStageSummary[];
  opportunityTypes: DashboardCategorySummary[];
  topAgencies: DashboardAgencySummary[];
  topPrimes: DashboardPrimeSummary[];
  highlights: DashboardHighlight[];
  futureOpportunities: number;
};

export type OpportunityListItem = DashboardOpportunity;

export type ContractListItem = Database["public"]["Tables"]["contracts"]["Row"] & {
  opportunity: Database["public"]["Tables"]["opportunities"]["Row"] | null;
};

export type VendorListItem = Database["public"]["Tables"]["vendors"]["Row"] & {
  totalContracts: number;
  totalCurrentAmount: number;
  expiringContracts: number;
  highScoreOpportunities: number;
  subvendorCount: number;
};

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotDashboardData();
  }

  const [
    contractsImported,
    highPriorityOpportunities,
    expiring90,
    expiring180,
    needingContactResearch,
    outreachDraftsReady,
    topOpportunities,
  ] = await Promise.all([
    countContracts(),
    countOpportunitiesByPriority("high"),
    countOpportunitiesExpiring(90),
    countOpportunitiesExpiring(180),
    countOpportunitiesByStatus("contact_research"),
    countOutreachDrafts(),
    getTopOpportunities(5000),
  ]);
  const intelligence = buildDashboardIntelligence(topOpportunities);

  return {
    hasSupabase: true,
    dataMode: "supabase",
    snapshotGeneratedAt: null,
    importedQueryLabel: null,
    contractsImported,
    highPriorityOpportunities,
    expiring90,
    expiring180,
    needingContactResearch,
    outreachDraftsReady,
    ...intelligence,
  };
}

export async function getImportHistory() {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotImportHistory();
  }

  const { data, error } = await supabase
    .from("import_jobs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) {
    throw new Error(`Could not load import history: ${error.message}`);
  }

  return data;
}

export async function getContracts(filters: ContractFilters): Promise<ContractListItem[]> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotContracts(filters);
  }

  let query = supabase.from("contracts").select("*").order("end_date", { ascending: true, nullsFirst: false }).limit(150);

  if (filters.keyword) {
    query = query.ilike("purpose", `%${filters.keyword}%`);
  }
  if (filters.agency) {
    query = query.ilike("contracting_agency", `%${filters.agency}%`);
  }
  if (filters.primeVendor) {
    query = query.ilike("prime_vendor_name", `%${filters.primeVendor}%`);
  }
  if (filters.endFrom) {
    query = query.gte("end_date", filters.endFrom);
  }
  if (filters.endTo) {
    query = query.lte("end_date", filters.endTo);
  }
  if (typeof filters.amountFrom === "number") {
    query = query.gte("current_amount", filters.amountFrom);
  }
  if (typeof filters.amountTo === "number") {
    query = query.lte("current_amount", filters.amountTo);
  }
  if (typeof filters.includesSubvendors === "boolean") {
    query = query.eq("includes_subvendors", filters.includesSubvendors);
  }

  const { data: contracts, error } = await query;
  if (error) {
    throw new Error(`Could not load contracts: ${error.message}`);
  }

  const opportunities = await getOpportunitiesForContracts(contracts.map((contract) => contract.id));
  return contracts
    .map((contract) => ({
      ...contract,
      opportunity: opportunities.get(contract.id) ?? null,
    }))
    .filter((contract) => {
      const score = contract.opportunity?.fit_score ?? null;
      if (typeof filters.minScore === "number" && (score == null || score < filters.minScore)) {
        return false;
      }
      if (typeof filters.maxScore === "number" && (score == null || score > filters.maxScore)) {
        return false;
      }
      return true;
    });
}

export async function getContractDetail(id: string) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotContractDetail(id);
  }

  const [{ data: contract, error }, { data: subcontracts, error: subError }, { data: opportunities, error: oppError }] =
    await Promise.all([
      supabase.from("contracts").select("*").eq("id", id).single(),
      supabase.from("subcontracts").select("*").eq("contract_id", id).order("sub_vendor_name"),
      supabase.from("opportunities").select("*").eq("contract_id", id).order("fit_score", { ascending: false }),
    ]);

  if (error) {
    throw new Error(`Could not load contract: ${error.message}`);
  }
  if (subError) {
    throw new Error(`Could not load subcontracts: ${subError.message}`);
  }
  if (oppError) {
    throw new Error(`Could not load related opportunities: ${oppError.message}`);
  }

  return { contract, subcontracts, opportunities };
}

export async function getVendors(): Promise<VendorListItem[]> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotVendors();
  }

  const [
    { data: vendors, error },
    { data: contracts, error: contractError },
    { data: subcontracts, error: subcontractError },
    { data: opportunities, error: opportunityError },
  ] = await Promise.all([
    supabase.from("vendors").select("*").order("display_name").limit(200),
    supabase.from("contracts").select("id,prime_vendor_id,current_amount,end_date").limit(5000),
    supabase.from("subcontracts").select("id,sub_vendor_id").limit(5000),
    supabase.from("opportunities").select("id,prime_vendor_id,fit_score").limit(5000),
  ]);

  if (error) {
    throw new Error(`Could not load vendors: ${error.message}`);
  }
  if (contractError) {
    throw new Error(`Could not load vendor contract counts: ${contractError.message}`);
  }
  if (subcontractError) {
    throw new Error(`Could not load vendor subcontract counts: ${subcontractError.message}`);
  }
  if (opportunityError) {
    throw new Error(`Could not load vendor opportunity counts: ${opportunityError.message}`);
  }

  const today = new Date();
  return vendors.map((vendor) => {
    const vendorContracts = contracts.filter((contract) => contract.prime_vendor_id === vendor.id);
    return {
      ...vendor,
      totalContracts: vendorContracts.length,
      totalCurrentAmount: vendorContracts.reduce((sum, contract) => sum + (contract.current_amount ?? 0), 0),
      expiringContracts: vendorContracts.filter((contract) => isWithinDays(contract.end_date, today, 180)).length,
      highScoreOpportunities: opportunities.filter(
        (opportunity) => opportunity.prime_vendor_id === vendor.id && opportunity.fit_score >= 80,
      ).length,
      subvendorCount: subcontracts.filter((subcontract) => subcontract.sub_vendor_id === vendor.id).length,
    };
  });
}

export async function getVendorDetail(id: string) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotVendorDetail(id);
  }

  const [
    { data: vendor, error },
    { data: primeContracts, error: primeError },
    { data: subcontracts, error: subError },
    { data: opportunities, error: oppError },
    { data: contacts, error: contactError },
  ] = await Promise.all([
    supabase.from("vendors").select("*").eq("id", id).single(),
    supabase.from("contracts").select("*").eq("prime_vendor_id", id).order("end_date", { ascending: true }),
    supabase.from("subcontracts").select("*").eq("sub_vendor_id", id).order("sub_contract_end_date", { ascending: true }),
    supabase.from("opportunities").select("*").eq("prime_vendor_id", id).order("fit_score", { ascending: false }),
    supabase.from("manual_contacts").select("*").eq("vendor_id", id).order("is_primary", { ascending: false }),
  ]);

  if (error) {
    throw new Error(`Could not load vendor: ${error.message}`);
  }
  if (primeError) {
    throw new Error(`Could not load prime contracts: ${primeError.message}`);
  }
  if (subError) {
    throw new Error(`Could not load subcontracts: ${subError.message}`);
  }
  if (oppError) {
    throw new Error(`Could not load vendor opportunities: ${oppError.message}`);
  }
  if (contactError) {
    throw new Error(`Could not load manual contacts: ${contactError.message}`);
  }

  return { vendor, primeContracts, subcontracts, opportunities, contacts };
}

export async function getOpportunities(): Promise<OpportunityListItem[]> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotOpportunities();
  }

  const { data: opportunities, error } = await supabase
    .from("opportunities")
    .select("*")
    .order("fit_score", { ascending: false })
    .limit(200);
  if (error) {
    throw new Error(`Could not load opportunities: ${error.message}`);
  }

  return attachContractsAndContacts(opportunities);
}

export async function getOpportunityDetail(id: string) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotOpportunityDetail(id);
  }

  const { data: opportunity, error } = await supabase.from("opportunities").select("*").eq("id", id).single();
  if (error) {
    throw new Error(`Could not load opportunity: ${error.message}`);
  }

  const contractId = opportunity.contract_id;
  const vendorId = opportunity.prime_vendor_id;

  const [
    { data: contract, error: contractError },
    { data: subcontracts, error: subError },
    { data: contacts, error: contactError },
    { data: outreachPackets, error: outreachError },
    { data: proposalPackets, error: proposalError },
  ] = await Promise.all([
    contractId ? supabase.from("contracts").select("*").eq("id", contractId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    contractId ? supabase.from("subcontracts").select("*").eq("contract_id", contractId) : Promise.resolve({ data: [], error: null }),
    vendorId ? supabase.from("manual_contacts").select("*").eq("vendor_id", vendorId) : Promise.resolve({ data: [], error: null }),
    supabase.from("outreach_packets").select("*").eq("opportunity_id", id).order("created_at", { ascending: false }),
    supabase.from("proposal_packets").select("*").eq("opportunity_id", id).order("created_at", { ascending: false }),
  ]);

  if (contractError) {
    throw new Error(`Could not load opportunity contract: ${contractError.message}`);
  }
  if (subError) {
    throw new Error(`Could not load opportunity subcontracts: ${subError.message}`);
  }
  if (contactError) {
    throw new Error(`Could not load opportunity contacts: ${contactError.message}`);
  }
  if (outreachError) {
    throw new Error(`Could not load outreach packets: ${outreachError.message}`);
  }
  if (proposalError) {
    throw new Error(`Could not load proposal packets: ${proposalError.message}`);
  }

  return { opportunity, contract, subcontracts, contacts, outreachPackets, proposalPackets };
}

export async function getOutreachPacket(id: string) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotOutreachPacket(id);
  }

  const { data, error } = await supabase.from("outreach_packets").select("*").eq("id", id).single();
  if (error) {
    throw new Error(`Could not load outreach packet: ${error.message}`);
  }

  return data;
}

export async function getProposalPacket(id: string) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotProposalPacket(id);
  }

  const { data, error } = await supabase.from("proposal_packets").select("*").eq("id", id).single();
  if (error) {
    throw new Error(`Could not load proposal packet: ${error.message}`);
  }

  return data;
}

export async function getAuthenticatedUserEmail() {
  if (!hasSupabaseEnv()) {
    return null;
  }

  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const { data } = await supabase.auth.getUser();
  return data.user?.email ?? null;
}

async function countContracts() {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return 0;
  }

  const { count, error } = await supabase.from("contracts").select("id", { count: "exact", head: true });
  if (error) {
    throw new Error(`Could not count contracts: ${error.message}`);
  }

  return count ?? 0;
}

async function countOpportunitiesByPriority(priority: string) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return 0;
  }

  const { count, error } = await supabase
    .from("opportunities")
    .select("id", { count: "exact", head: true })
    .eq("priority", priority);
  if (error) {
    throw new Error(`Could not count opportunities: ${error.message}`);
  }

  return count ?? 0;
}

async function countOpportunitiesExpiring(days: number) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return 0;
  }

  const { count, error } = await supabase
    .from("opportunities")
    .select("id", { count: "exact", head: true })
    .gte("days_until_end", 0)
    .lte("days_until_end", days);
  if (error) {
    throw new Error(`Could not count expiring opportunities: ${error.message}`);
  }

  return count ?? 0;
}

async function countOpportunitiesByStatus(status: Database["public"]["Tables"]["opportunities"]["Row"]["status"]) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return 0;
  }

  const { count, error } = await supabase
    .from("opportunities")
    .select("id", { count: "exact", head: true })
    .eq("status", status);
  if (error) {
    throw new Error(`Could not count opportunity status: ${error.message}`);
  }

  return count ?? 0;
}

async function countOutreachDrafts() {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return 0;
  }

  const { count, error } = await supabase
    .from("outreach_packets")
    .select("id", { count: "exact", head: true })
    .eq("status", "draft");
  if (error) {
    throw new Error(`Could not count outreach drafts: ${error.message}`);
  }

  return count ?? 0;
}

async function getTopOpportunities(limit: number): Promise<OpportunityListItem[]> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .order("priority", { ascending: true })
    .order("fit_score", { ascending: false })
    .limit(limit);
  if (error) {
    throw new Error(`Could not load top opportunities: ${error.message}`);
  }

  return attachContractsAndContacts(data);
}

async function getOpportunitiesForContracts(contractIds: string[]) {
  const supabase = await getOptionalSupabaseServerClient();
  const byContract = new Map<string, Database["public"]["Tables"]["opportunities"]["Row"]>();
  if (!supabase || contractIds.length === 0) {
    return byContract;
  }

  const { data, error } = await supabase.from("opportunities").select("*").in("contract_id", contractIds);
  if (error) {
    throw new Error(`Could not load opportunity scores: ${error.message}`);
  }

  for (const opportunity of data) {
    if (opportunity.contract_id) {
      byContract.set(opportunity.contract_id, opportunity);
    }
  }

  return byContract;
}

async function attachContractsAndContacts(
  opportunities: Database["public"]["Tables"]["opportunities"]["Row"][],
): Promise<OpportunityListItem[]> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase || opportunities.length === 0) {
    return opportunities.map((opportunity) => ({ ...opportunity, contract: null, contactCount: 0 }));
  }

  const contractIds = opportunities
    .map((opportunity) => opportunity.contract_id)
    .filter((id): id is string => Boolean(id));
  const vendorIds = opportunities
    .map((opportunity) => opportunity.prime_vendor_id)
    .filter((id): id is string => Boolean(id));

  const [{ data: contracts, error: contractError }, { data: contacts, error: contactError }] = await Promise.all([
    contractIds.length > 0
      ? supabase.from("contracts").select("*").in("id", contractIds)
      : Promise.resolve({ data: [], error: null }),
    vendorIds.length > 0
      ? supabase.from("manual_contacts").select("id,vendor_id").in("vendor_id", vendorIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (contractError) {
    throw new Error(`Could not attach contracts: ${contractError.message}`);
  }
  if (contactError) {
    throw new Error(`Could not attach manual contact counts: ${contactError.message}`);
  }

  const contractsById = new Map(contracts.map((contract) => [contract.id, contract]));
  return opportunities.map((opportunity) => ({
    ...opportunity,
    contract: opportunity.contract_id ? contractsById.get(opportunity.contract_id) ?? null : null,
    contactCount: contacts.filter((contact) => contact.vendor_id === opportunity.prime_vendor_id).length,
  }));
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
