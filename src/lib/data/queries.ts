import type { Database, OpportunityStatus } from "@/lib/database.types";
import {
  buildDashboardIntelligence,
  normalizeOpportunityTiming,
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
  getSnapshotWorkflowMonitorData,
  getSnapshotVendors,
} from "@/lib/data/local-snapshot";
import { buildWorkflowMonitor, type WorkflowMonitorData } from "@/lib/agents/contract-workflow";
import {
  getOptionalSupabaseServerClient,
  hasSupabaseAdminEnv,
  hasSupabaseEnv,
} from "@/lib/supabase/server";
import { buildVendorAggregateMap, emptyVendorAggregate } from "@/lib/data/vendor-aggregates";
import { OPPORTUNITY_PAGE_SIZE } from "@/lib/data/opportunity-pagination";
import { VENDOR_PAGE_SIZE } from "@/lib/data/vendor-pagination";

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

export type OpportunityFilters = {
  status?: OpportunityStatus | undefined;
  priority?: "high" | "medium" | "low" | undefined;
  minScore?: number | undefined;
  page?: number | undefined;
};

export type OpportunityPage = {
  items: OpportunityListItem[];
  total: number;
  page: number;
  pageSize: number;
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

export type VendorFilters = {
  query?: string | undefined;
  page?: number | undefined;
};

export type VendorPage = {
  items: VendorListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotDashboardData();
  }

  const [contractsImported, outreachDraftsReady, opportunityRows] = await Promise.all([
    countContracts(),
    countOutreachDrafts(),
    getAllOpportunityRows(),
  ]);
  const opportunities = await attachContractsAndContacts(opportunityRows);
  const refreshed = opportunities.map((opportunity) =>
    normalizeOpportunityTiming(opportunity, opportunity.contract?.end_date ?? null),
  );
  const intelligence = buildDashboardIntelligence(refreshed);

  return {
    hasSupabase: true,
    dataMode: "supabase",
    snapshotGeneratedAt: null,
    importedQueryLabel: null,
    contractsImported,
    highPriorityOpportunities: refreshed.filter((opportunity) => opportunity.priority === "high").length,
    expiring90: refreshed.filter(
      (opportunity) =>
        opportunity.days_until_end != null &&
        opportunity.days_until_end >= 0 &&
        opportunity.days_until_end <= 90,
    ).length,
    expiring180: refreshed.filter(
      (opportunity) =>
        opportunity.days_until_end != null &&
        opportunity.days_until_end >= 0 &&
        opportunity.days_until_end <= 180,
    ).length,
    needingContactResearch: refreshed.filter((opportunity) => opportunity.contactCount === 0).length,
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

export async function getWorkflowMonitorData(): Promise<WorkflowMonitorData> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotWorkflowMonitorData();
  }

  const [
    { data: importJobs, error: importError },
    contracts,
    opportunities,
    manualContacts,
    outreachPackets,
    proposalPackets,
    { data: agentRuns, error: runError },
  ] = await Promise.all([
    supabase.from("import_jobs").select("*").order("created_at", { ascending: false }).limit(25),
    fetchAllPages((from, to) => supabase.from("contracts").select("*").range(from, to), "workflow contracts"),
    fetchAllPages(
      (from, to) => supabase.from("opportunities").select("*").order("fit_score", { ascending: false }).range(from, to),
      "workflow opportunities",
    ),
    fetchAllPages((from, to) => supabase.from("manual_contacts").select("*").range(from, to), "workflow contacts"),
    fetchAllPages(
      (from, to) => supabase.from("outreach_packets").select("*").order("created_at", { ascending: false }).range(from, to),
      "workflow outreach packets",
    ),
    fetchAllPages(
      (from, to) => supabase.from("proposal_packets").select("*").order("created_at", { ascending: false }).range(from, to),
      "workflow proposal packets",
    ),
    supabase.from("agent_runs").select("*").order("started_at", { ascending: false }).limit(250),
  ]);

  if (importError) {
    throw new Error(`Could not load workflow imports: ${importError.message}`);
  }
  if (runError) {
    throw new Error(`Could not load workflow agent runs: ${runError.message}`);
  }

  const contractsById = new Map(contracts.map((contract) => [contract.id, contract]));
  const refreshedOpportunities = opportunities.map((opportunity) =>
    normalizeOpportunityTiming(
      opportunity,
      opportunity.contract_id ? contractsById.get(opportunity.contract_id)?.end_date ?? null : null,
    ),
  );

  return buildWorkflowMonitor({
    dataMode: "supabase",
    writable: hasSupabaseAdminEnv(),
    importJobs,
    contracts,
    opportunities: refreshedOpportunities,
    manualContacts,
    outreachPackets,
    proposalPackets,
    agentRuns,
  });
}

export async function getContracts(filters: ContractFilters): Promise<ContractListItem[]> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotContracts(filters);
  }

  const hasScoreFilter = typeof filters.minScore === "number" || typeof filters.maxScore === "number";
  if (hasScoreFilter) {
    const matchingOpportunities = await getOpportunitiesByScore(filters.minScore, filters.maxScore);
    const opportunitiesByContract = new Map<string, Database["public"]["Tables"]["opportunities"]["Row"]>();
    for (const opportunity of matchingOpportunities) {
      if (opportunity.contract_id && !opportunitiesByContract.has(opportunity.contract_id)) {
        opportunitiesByContract.set(opportunity.contract_id, opportunity);
      }
    }

    const contracts = await getContractsByIds(Array.from(opportunitiesByContract.keys()));
    return contracts
      .filter((contract) => matchesBaseContractFilters(contract, filters))
      .toSorted((left, right) => compareNullableDates(left.end_date, right.end_date))
      .slice(0, 150)
      .map((contract) => {
        const opportunity = opportunitiesByContract.get(contract.id) ?? null;
        return {
          ...contract,
          opportunity: opportunity ? normalizeOpportunityTiming(opportunity, contract.end_date) : null,
        };
      });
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
  return contracts.map((contract) => {
    const opportunity = opportunities.get(contract.id) ?? null;
    return {
      ...contract,
      opportunity: opportunity ? normalizeOpportunityTiming(opportunity, contract.end_date) : null,
    };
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

  return {
    contract,
    subcontracts,
    opportunities: opportunities.map((opportunity) => normalizeOpportunityTiming(opportunity, contract.end_date)),
  };
}

export async function getVendors(filters: VendorFilters = {}): Promise<VendorPage> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotVendors(filters);
  }

  const page = Math.max(1, filters.page ?? 1);
  const from = (page - 1) * VENDOR_PAGE_SIZE;
  let query = supabase.from("vendors").select("*", { count: "exact" }).order("display_name");
  if (filters.query) {
    query = query.ilike("display_name", `%${filters.query}%`);
  }

  const { data: vendors, count, error } = await query.range(from, from + VENDOR_PAGE_SIZE - 1);

  if (error) {
    throw new Error(`Could not load vendors: ${error.message}`);
  }
  const vendorIds = vendors.map((vendor) => vendor.id);
  const [contracts, subcontracts, opportunities] = await Promise.all([
    fetchRowsByIds(vendorIds, (ids) =>
      fetchAllPages(
        (from, to) =>
          supabase
            .from("contracts")
            .select("id,prime_vendor_id,current_amount,end_date")
            .in("prime_vendor_id", ids)
            .order("id")
            .range(from, to),
        "vendor contract aggregates",
      ),
    ),
    fetchRowsByIds(vendorIds, (ids) =>
      fetchAllPages(
        (from, to) =>
          supabase
            .from("subcontracts")
            .select("id,sub_vendor_id")
            .in("sub_vendor_id", ids)
            .order("id")
            .range(from, to),
        "vendor subcontract aggregates",
      ),
    ),
    fetchRowsByIds(vendorIds, (ids) =>
      fetchAllPages(
        (from, to) =>
          supabase
            .from("opportunities")
            .select("id,prime_vendor_id,fit_score")
            .in("prime_vendor_id", ids)
            .order("id")
            .range(from, to),
        "vendor opportunity aggregates",
      ),
    ),
  ]);
  const aggregates = buildVendorAggregateMap(vendorIds, contracts, subcontracts, opportunities);

  const items = vendors.map((vendor) => {
    const aggregate = aggregates.get(vendor.id) ?? emptyVendorAggregate();
    return {
      ...vendor,
      ...aggregate,
    };
  });

  return { items, total: count ?? 0, page, pageSize: VENDOR_PAGE_SIZE };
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

  const contractsById = new Map(primeContracts.map((contract) => [contract.id, contract]));
  return {
    vendor,
    primeContracts,
    subcontracts,
    opportunities: opportunities.map((opportunity) =>
      normalizeOpportunityTiming(
        opportunity,
        opportunity.contract_id ? contractsById.get(opportunity.contract_id)?.end_date ?? null : null,
      ),
    ),
    contacts,
  };
}

export async function getOpportunities(filters: OpportunityFilters = {}): Promise<OpportunityPage> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return getSnapshotOpportunities(filters);
  }

  const page = Math.max(1, filters.page ?? 1);
  const from = (page - 1) * OPPORTUNITY_PAGE_SIZE;
  let query = supabase
    .from("opportunities")
    .select("*", { count: "exact" })
    .order("fit_score", { ascending: false })
    .order("updated_at", { ascending: false });

  if (filters.status) {
    query = query.eq("status", filters.status);
  }
  if (filters.priority) {
    query = query.eq("priority", filters.priority);
  }
  if (typeof filters.minScore === "number") {
    query = query.gte("fit_score", filters.minScore);
  }

  const { data: opportunities, count, error } = await query.range(
    from,
    from + OPPORTUNITY_PAGE_SIZE - 1,
  );
  if (error) {
    throw new Error(`Could not load opportunities: ${error.message}`);
  }

  return {
    items: await attachContractsAndContacts(opportunities),
    total: count ?? 0,
    page,
    pageSize: OPPORTUNITY_PAGE_SIZE,
  };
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

  return {
    opportunity: normalizeOpportunityTiming(opportunity, contract?.end_date ?? null),
    contract,
    subcontracts,
    contacts,
    outreachPackets,
    proposalPackets,
  };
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

async function getAllOpportunityRows() {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  return fetchAllPages(
    (from, to) =>
      supabase
        .from("opportunities")
        .select("*")
        .order("fit_score", { ascending: false })
        .range(from, to),
    "dashboard opportunities",
  );
}

async function getOpportunitiesByScore(minScore: number | undefined, maxScore: number | undefined) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  return fetchAllPages(
    (from, to) => {
      let query = supabase
        .from("opportunities")
        .select("*")
        .order("fit_score", { ascending: false })
        .range(from, to);
      if (typeof minScore === "number") {
        query = query.gte("fit_score", minScore);
      }
      if (typeof maxScore === "number") {
        query = query.lte("fit_score", maxScore);
      }
      return query;
    },
    "contract score filters",
  );
}

async function getContractsByIds(contractIds: string[]) {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  return fetchRowsByIds(contractIds, async (ids) => {
    const { data, error } = await supabase.from("contracts").select("*").in("id", ids);
    if (error) {
      throw new Error(`Could not load score-filtered contracts: ${error.message}`);
    }
    return data;
  });
}

async function attachContractsAndContacts(
  opportunities: Database["public"]["Tables"]["opportunities"]["Row"][],
): Promise<OpportunityListItem[]> {
  const supabase = await getOptionalSupabaseServerClient();
  if (!supabase || opportunities.length === 0) {
    return opportunities.map((opportunity) => ({
      ...normalizeOpportunityTiming(opportunity, null),
      contract: null,
      contactCount: 0,
    }));
  }

  const contractIds = uniqueStrings(
    opportunities.map((opportunity) => opportunity.contract_id).filter((id): id is string => Boolean(id)),
  );
  const vendorIds = uniqueStrings(
    opportunities.map((opportunity) => opportunity.prime_vendor_id).filter((id): id is string => Boolean(id)),
  );

  const [contracts, contacts] = await Promise.all([
    fetchRowsByIds(contractIds, async (ids) => {
      const { data, error } = await supabase.from("contracts").select("*").in("id", ids);
      if (error) {
        throw new Error(`Could not attach contracts: ${error.message}`);
      }
      return data;
    }),
    fetchRowsByIds(vendorIds, async (ids) => {
      const { data, error } = await supabase.from("manual_contacts").select("id,vendor_id").in("vendor_id", ids);
      if (error) {
        throw new Error(`Could not attach manual contact counts: ${error.message}`);
      }
      return data;
    }),
  ]);

  const contractsById = new Map(contracts.map((contract) => [contract.id, contract]));
  const contactCounts = new Map<string, number>();
  for (const contact of contacts) {
    if (contact.vendor_id) {
      contactCounts.set(contact.vendor_id, (contactCounts.get(contact.vendor_id) ?? 0) + 1);
    }
  }

  return opportunities.map((opportunity) => {
    const contract = opportunity.contract_id ? contractsById.get(opportunity.contract_id) ?? null : null;
    return {
      ...normalizeOpportunityTiming(opportunity, contract?.end_date ?? null),
      contract,
      contactCount: opportunity.prime_vendor_id ? contactCounts.get(opportunity.prime_vendor_id) ?? 0 : 0,
    };
  });
}

function matchesBaseContractFilters(
  contract: Database["public"]["Tables"]["contracts"]["Row"],
  filters: ContractFilters,
) {
  if (filters.keyword && !textIncludes(contract.purpose, filters.keyword)) {
    return false;
  }
  if (filters.agency && !textIncludes(contract.contracting_agency, filters.agency)) {
    return false;
  }
  if (filters.primeVendor && !textIncludes(contract.prime_vendor_name, filters.primeVendor)) {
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
  return true;
}

type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  label: string,
  pageSize = 1000,
) {
  const rows: T[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) {
      throw new Error(`Could not load ${label}: ${error.message}`);
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) {
      return rows;
    }
    from += pageSize;
  }
}

async function fetchRowsByIds<T>(
  ids: string[],
  fetchChunk: (ids: string[]) => Promise<T[]>,
  chunkSize = 200,
) {
  const rows: T[] = [];
  for (let index = 0; index < ids.length; index += chunkSize) {
    rows.push(...(await fetchChunk(ids.slice(index, index + chunkSize))));
  }
  return rows;
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values));
}

function textIncludes(value: string | null, needle: string) {
  return (value ?? "").toLowerCase().includes(needle.toLowerCase());
}

function compareNullableDates(left: string | null, right: string | null) {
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
