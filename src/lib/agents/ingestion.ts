import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CheckbookContractsParams, CheckbookRecord } from "@/lib/checkbook/client";
import { fetchContractsPage } from "@/lib/checkbook/client";
import {
  buildContractPayloads,
  buildSubcontractPayloads,
  buildVendorPayloads,
  chunkPayloads,
  countFullyProcessedRecords,
  type PersistedContractRef,
  type PersistedVendorRef,
} from "@/lib/agents/ingestion-payloads";
import type { Database, Json } from "@/lib/database.types";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Db = SupabaseClient<Database>;
type VendorInsert = Database["public"]["Tables"]["vendors"]["Insert"];
type ContractInsert = Database["public"]["Tables"]["contracts"]["Insert"];
type SubcontractInsert = Database["public"]["Tables"]["subcontracts"]["Insert"];

export type IngestionResult = {
  importJobId: string;
  recordsFetched: number;
  contractsUpserted: number;
  subcontractsUpserted: number;
  touchedContractIds: string[];
  compatibilityFallbackUsed: boolean;
};

export class CheckbookIngestionError extends Error {
  constructor(
    message: string,
    readonly touchedContractIds: string[],
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "CheckbookIngestionError";
  }
}

export async function checkbookIngestionAgent(params: CheckbookContractsParams): Promise<IngestionResult> {
  const supabase = getSupabaseAdminClient();
  const run = await createAgentRun(supabase, "checkbookIngestionAgent", paramsToJson(params));
  let importJob: Awaited<ReturnType<typeof createImportJob>>;
  try {
    importJob = await createImportJob(supabase, params);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Could not create the Checkbook import job.";
    await finishAgentRun(supabase, run.id, "failed", {}, message);
    throw error;
  }

  let fetchedRecords: CheckbookRecord[] = [];
  let compatibilityFallbackUsed = false;
  const vendorsByNormalizedName = new Map<string, PersistedVendorRef>();
  const contractsBySourceHash = new Map<string, PersistedContractRef>();
  const persistedSubcontractHashes = new Set<string>();
  const touchedContractIds = new Set<string>();

  try {
    const page = await fetchContractsPage({
      ...params,
      max_records: Math.min(params.max_records ?? 1000, 1000),
    });
    fetchedRecords = page.records;
    compatibilityFallbackUsed = page.compatibilityFallbackUsed;

    await updateImportJob(supabase, importJob.id, {
      request_xml: page.requestXml,
      status: "running",
      response_record_count: fetchedRecords.length,
    });

    const observedAt = new Date().toISOString();
    await upsertVendorPayloads(
      supabase,
      buildVendorPayloads(fetchedRecords, observedAt),
      vendorsByNormalizedName,
    );
    await upsertContractPayloads(
      supabase,
      buildContractPayloads(fetchedRecords, params, vendorsByNormalizedName, observedAt),
      contractsBySourceHash,
      touchedContractIds,
    );
    await upsertSubcontractPayloads(
      supabase,
      buildSubcontractPayloads(fetchedRecords, vendorsByNormalizedName, contractsBySourceHash),
      persistedSubcontractHashes,
    );

    const recordsProcessed = countFullyProcessedRecords(
      fetchedRecords,
      new Set(contractsBySourceHash.keys()),
      persistedSubcontractHashes,
    );
    await updateImportJob(supabase, importJob.id, {
      status: "succeeded",
      finished_at: new Date().toISOString(),
      response_record_count: fetchedRecords.length,
    });
    await finishAgentRun(supabase, run.id, "succeeded", {
      importJobId: importJob.id,
      recordsFetched: fetchedRecords.length,
      recordsProcessed,
      vendorsUpserted: vendorsByNormalizedName.size,
      contractsUpserted: contractsBySourceHash.size,
      subcontractsUpserted: persistedSubcontractHashes.size,
      touchedContracts: touchedContractIds.size,
      compatibilityFallbackUsed,
    });

    return {
      importJobId: importJob.id,
      recordsFetched: fetchedRecords.length,
      contractsUpserted: contractsBySourceHash.size,
      subcontractsUpserted: persistedSubcontractHashes.size,
      touchedContractIds: Array.from(touchedContractIds),
      compatibilityFallbackUsed,
    };
  } catch (error: unknown) {
    const recordsProcessed = countFullyProcessedRecords(
      fetchedRecords,
      new Set(contractsBySourceHash.keys()),
      persistedSubcontractHashes,
    );
    const cause = error instanceof Error ? error.message : "Unknown ingestion error";
    const message = `Import failed after fully persisting ${recordsProcessed} of ${fetchedRecords.length} fetched rows (${contractsBySourceHash.size} contracts and ${persistedSubcontractHashes.size} subcontracts): ${cause}`;
    const failureOutput = {
      importJobId: importJob.id,
      recordsFetched: fetchedRecords.length,
      recordsProcessed,
      vendorsUpserted: vendorsByNormalizedName.size,
      contractsUpserted: contractsBySourceHash.size,
      subcontractsUpserted: persistedSubcontractHashes.size,
      touchedContracts: touchedContractIds.size,
      compatibilityFallbackUsed,
    };
    const loggingResults = await Promise.allSettled([
      updateImportJob(supabase, importJob.id, {
        status: "failed",
        finished_at: new Date().toISOString(),
        response_record_count: fetchedRecords.length,
        error_message: message,
      }),
      finishAgentRun(supabase, run.id, "failed", failureOutput, message),
    ]);
    const loggingErrors = loggingResults.flatMap((result) =>
      result.status === "rejected"
        ? [result.reason instanceof Error ? result.reason.message : "Unknown import logging failure"]
        : [],
    );
    const finalMessage =
      loggingErrors.length > 0
        ? `${message} The import failure was only partially logged: ${loggingErrors.join("; ")}`
        : message;
    throw new CheckbookIngestionError(finalMessage, Array.from(touchedContractIds), { cause: error });
  }
}

async function upsertVendorPayloads(
  supabase: Db,
  payloads: VendorInsert[],
  persisted: Map<string, PersistedVendorRef>,
) {
  const chunks = chunkPayloads(payloads);
  for (const [index, chunk] of chunks.entries()) {
    const { data, error } = await supabase
      .from("vendors")
      .upsert(chunk, { onConflict: "normalized_name" })
      .select("id,normalized_name,display_name");
    if (error) {
      throw bulkUpsertError("vendors", index, chunks.length, chunk.length, error.message);
    }

    for (const vendor of data) {
      persisted.set(vendor.normalized_name, vendor);
    }
    assertChunkWasReturned(
      "vendors",
      index,
      chunks.length,
      chunk.map((payload) => payload.normalized_name),
      persisted,
    );
  }
}

async function upsertContractPayloads(
  supabase: Db,
  payloads: ContractInsert[],
  persisted: Map<string, PersistedContractRef>,
  touchedContractIds: Set<string>,
) {
  const chunks = chunkPayloads(payloads);
  for (const [index, chunk] of chunks.entries()) {
    const { data, error } = await supabase
      .from("contracts")
      .upsert(chunk, { onConflict: "source_hash" })
      .select("id,source_hash,prime_vendor_id");
    if (error) {
      throw bulkUpsertError("contracts", index, chunks.length, chunk.length, error.message);
    }

    for (const contract of data) {
      persisted.set(contract.source_hash, contract);
      touchedContractIds.add(contract.id);
    }
    assertChunkWasReturned(
      "contracts",
      index,
      chunks.length,
      chunk.map((payload) => payload.source_hash),
      persisted,
    );
  }
}

async function upsertSubcontractPayloads(
  supabase: Db,
  payloads: SubcontractInsert[],
  persistedHashes: Set<string>,
) {
  const chunks = chunkPayloads(payloads);
  for (const [index, chunk] of chunks.entries()) {
    const { error } = await supabase.from("subcontracts").upsert(chunk, { onConflict: "source_hash" });
    if (error) {
      throw bulkUpsertError("subcontracts", index, chunks.length, chunk.length, error.message);
    }
    for (const payload of chunk) {
      persistedHashes.add(payload.source_hash);
    }
  }
}

function assertChunkWasReturned(
  entity: string,
  chunkIndex: number,
  chunkCount: number,
  expectedKeys: string[],
  persisted: ReadonlyMap<string, unknown>,
) {
  const missingKey = expectedKeys.find((key) => !persisted.has(key));
  if (missingKey) {
    throw new Error(
      `Could not confirm ${entity} bulk upsert chunk ${chunkIndex + 1}/${chunkCount}: Supabase did not return conflict key "${missingKey}".`,
    );
  }
}

function bulkUpsertError(entity: string, chunkIndex: number, chunkCount: number, rowCount: number, message: string) {
  return new Error(
    `Could not bulk upsert ${entity} chunk ${chunkIndex + 1}/${chunkCount} (${rowCount} rows): ${message}`,
  );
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
  return { ...params } as Json;
}
