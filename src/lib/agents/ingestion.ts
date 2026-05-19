import type { SupabaseClient } from "@supabase/supabase-js";
import type { CheckbookContractsParams, CheckbookRecord } from "@/lib/checkbook/client";
import {
  createContractSourceHash,
  createSubcontractSourceHash,
  fetchContractsPaginated,
  getCheckbookField,
  parseCheckbookAmount,
  parseCheckbookBoolean,
  parseCheckbookDate,
} from "@/lib/checkbook/client";
import { displayVendorName, normalizeVendorName } from "@/lib/checkbook/normalize";
import type { Database, Json } from "@/lib/database.types";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Db = SupabaseClient<Database>;
type VendorRow = Database["public"]["Tables"]["vendors"]["Row"];
type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];

export type IngestionResult = {
  importJobId: string;
  recordsFetched: number;
  contractsUpserted: number;
  subcontractsUpserted: number;
};

export async function checkbookIngestionAgent(params: CheckbookContractsParams): Promise<IngestionResult> {
  const supabase = getSupabaseAdminClient();
  const run = await createAgentRun(supabase, "checkbookIngestionAgent", paramsToJson(params));

  const importJob = await createImportJob(supabase, params);

  try {
    const paginated = await fetchContractsPaginated(params);
    const firstRequestXml = paginated.pages.at(0)?.requestXml ?? "";
    let contractsUpserted = 0;
    let subcontractsUpserted = 0;

    await updateImportJob(supabase, importJob.id, {
      request_xml: firstRequestXml,
      status: "running",
      response_record_count: paginated.records.length,
    });

    for (const record of paginated.records) {
      const primeVendor = await upsertVendorFromRecord(supabase, record, "prime");
      const contract = await upsertContractFromRecord(supabase, record, primeVendor, params);
      contractsUpserted += 1;

      const subVendorName = getCheckbookField(record, "sub_vendor");
      if (subVendorName) {
        const subVendor = await upsertVendorFromRecord(supabase, record, "sub");
        await upsertSubcontractFromRecord(supabase, record, contract, primeVendor, subVendor);
        subcontractsUpserted += 1;
      }
    }

    await updateImportJob(supabase, importJob.id, {
      status: "succeeded",
      finished_at: new Date().toISOString(),
      response_record_count: paginated.records.length,
    });
    await finishAgentRun(supabase, run.id, "succeeded", {
      importJobId: importJob.id,
      recordsFetched: paginated.records.length,
      contractsUpserted,
      subcontractsUpserted,
    });

    return {
      importJobId: importJob.id,
      recordsFetched: paginated.records.length,
      contractsUpserted,
      subcontractsUpserted,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown ingestion error";
    await updateImportJob(supabase, importJob.id, {
      status: "failed",
      finished_at: new Date().toISOString(),
      error_message: message,
    });
    await finishAgentRun(supabase, run.id, "failed", { importJobId: importJob.id }, message);
    throw error;
  }
}

async function createImportJob(supabase: Db, params: CheckbookContractsParams) {
  const { data, error } = await supabase
    .from("import_jobs")
    .insert({
      status: "running",
      records_from: params.records_from ?? 1,
      max_records: params.max_records ?? 1000,
      fiscal_year: params.fiscal_year ?? null,
      status_filter: params.status,
      category_filter: params.category,
      started_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`Could not create import job: ${error.message}`);
  }

  return data;
}

async function updateImportJob(
  supabase: Db,
  id: string,
  values: Database["public"]["Tables"]["import_jobs"]["Update"],
) {
  const { error } = await supabase.from("import_jobs").update(values).eq("id", id);
  if (error) {
    throw new Error(`Could not update import job: ${error.message}`);
  }
}

async function upsertVendorFromRecord(supabase: Db, record: CheckbookRecord, kind: "prime" | "sub") {
  const nameField = kind === "prime" ? "prime_vendor" : "sub_vendor";
  const mwbeField = kind === "prime" ? "prime_vendor_mwbe_category" : "sub_vendor_mwbe_category";
  const rawName = getCheckbookField(record, nameField) ?? "Unknown vendor";
  const normalizedName = normalizeVendorName(rawName);

  const { data, error } = await supabase
    .from("vendors")
    .upsert(
      {
        normalized_name: normalizedName,
        display_name: displayVendorName(rawName),
        mwbe_category: getCheckbookField(record, mwbeField),
        woman_owned_business: kind === "prime" ? getCheckbookField(record, "prime_woman_owned_business") : null,
        emerging_business: kind === "prime" ? getCheckbookField(record, "prime_emerging_business") : null,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "normalized_name" },
    )
    .select("*")
    .single();

  if (error) {
    throw new Error(`Could not upsert vendor "${rawName}": ${error.message}`);
  }

  return data;
}

async function upsertContractFromRecord(
  supabase: Db,
  record: CheckbookRecord,
  primeVendor: VendorRow,
  params: CheckbookContractsParams,
) {
  const sourceContractId = getCheckbookField(record, "prime_contract_id") ?? "UNKNOWN";
  const primeVendorName = getCheckbookField(record, "prime_vendor") ?? primeVendor.display_name;
  const sourceHash = createContractSourceHash(record);

  const { data, error } = await supabase
    .from("contracts")
    .upsert(
      {
        source_contract_id: sourceContractId,
        source_contract_version: getCheckbookField(record, "prime_contract_version"),
        parent_contract_id: getCheckbookField(record, "parent_contract_id"),
        document_code: getCheckbookField(record, "document_code"),
        prime_vendor_id: primeVendor.id,
        prime_vendor_name: primeVendorName,
        contracting_agency: getCheckbookField(record, "prime_contracting_agency"),
        purpose: getCheckbookField(record, "prime_contract_purpose"),
        expense_category: getCheckbookField(record, "prime_contract_expense_category"),
        award_method: getCheckbookField(record, "prime_contract_award_method"),
        contract_type: getCheckbookField(record, "prime_contract_type"),
        industry: null,
        contract_class: getCheckbookField(record, "contract_class"),
        current_amount: parseCheckbookAmount(getCheckbookField(record, "prime_contract_current_amount")),
        original_amount: parseCheckbookAmount(getCheckbookField(record, "prime_contract_original_amount")),
        spent_to_date: parseCheckbookAmount(getCheckbookField(record, "prime_vendor_spent_to_date")),
        start_date: parseCheckbookDate(getCheckbookField(record, "prime_contract_start_date")),
        end_date: parseCheckbookDate(getCheckbookField(record, "prime_contract_end_date")),
        registration_date: parseCheckbookDate(getCheckbookField(record, "mocs_registered")),
        received_date: null,
        fiscal_year: getCheckbookField(record, "year") ?? params.fiscal_year ?? null,
        status: params.status,
        category: params.category,
        includes_subvendors: parseCheckbookBoolean(getCheckbookField(record, "contract_includes_sub_vendors")),
        raw_record: record.raw as Json,
        source_hash: sourceHash,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "source_hash" },
    )
    .select("*")
    .single();

  if (error) {
    throw new Error(`Could not upsert contract "${sourceContractId}": ${error.message}`);
  }

  return data;
}

async function upsertSubcontractFromRecord(
  supabase: Db,
  record: CheckbookRecord,
  contract: ContractRow,
  primeVendor: VendorRow,
  subVendor: VendorRow,
) {
  const subVendorName = getCheckbookField(record, "sub_vendor") ?? subVendor.display_name;
  const sourceHash = createSubcontractSourceHash(record);
  const { error } = await supabase.from("subcontracts").upsert(
    {
      contract_id: contract.id,
      prime_vendor_id: primeVendor.id,
      sub_vendor_id: subVendor.id,
      sub_vendor_name: subVendorName,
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
    },
    { onConflict: "source_hash" },
  );

  if (error) {
    throw new Error(`Could not upsert subcontract "${subVendorName}": ${error.message}`);
  }
}

async function createAgentRun(supabase: Db, agentName: string, input: Json) {
  const { data, error } = await supabase
    .from("agent_runs")
    .insert({
      agent_name: agentName,
      status: "running",
      input,
      started_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`Could not create agent run: ${error.message}`);
  }

  return data;
}

async function finishAgentRun(
  supabase: Db,
  id: string,
  status: "succeeded" | "failed",
  output: Json,
  errorMessage?: string,
) {
  const { error } = await supabase
    .from("agent_runs")
    .update({
      status,
      output,
      error_message: errorMessage ?? null,
      finished_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    throw new Error(`Could not finish agent run: ${error.message}`);
  }
}

function paramsToJson(params: CheckbookContractsParams): Json {
  return {
    ...params,
  } as Json;
}
