import type { CheckbookContractsParams, CheckbookRecord } from "@/lib/checkbook/client";
import {
  createContractSourceHash,
  createSubcontractSourceHash,
  getCheckbookField,
  parseCheckbookAmount,
  parseCheckbookBoolean,
  parseCheckbookDate,
} from "@/lib/checkbook/client";
import { displayVendorName, normalizeVendorName } from "@/lib/checkbook/normalize";
import type { Database } from "@/lib/database.types";

type VendorInsert = Database["public"]["Tables"]["vendors"]["Insert"];
type ContractInsert = Database["public"]["Tables"]["contracts"]["Insert"];
type SubcontractInsert = Database["public"]["Tables"]["subcontracts"]["Insert"];

export type PersistedVendorRef = Pick<
  Database["public"]["Tables"]["vendors"]["Row"],
  "id" | "normalized_name" | "display_name"
>;

export type PersistedContractRef = Pick<
  Database["public"]["Tables"]["contracts"]["Row"],
  "id" | "source_hash" | "prime_vendor_id"
>;

export const INGESTION_CHUNK_SIZE = 200;

export function chunkPayloads<T>(rows: readonly T[], chunkSize = INGESTION_CHUNK_SIZE): T[][] {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new Error(`Ingestion chunk size must be a positive integer; received ${chunkSize}.`);
  }

  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += chunkSize) {
    chunks.push(rows.slice(index, index + chunkSize));
  }
  return chunks;
}

export function isUsableSubVendorName(value: string | null | undefined) {
  const trimmed = value?.trim();
  return Boolean(trimmed && trimmed !== "-");
}

export function buildVendorPayloads(records: readonly CheckbookRecord[], observedAt: string): VendorInsert[] {
  const payloads = new Map<string, VendorInsert>();

  for (const record of records) {
    addVendorPayload(payloads, record, "prime", observedAt);
    addVendorPayload(payloads, record, "sub", observedAt);
  }

  return Array.from(payloads.values());
}

export function buildContractPayloads(
  records: readonly CheckbookRecord[],
  params: CheckbookContractsParams,
  vendorsByNormalizedName: ReadonlyMap<string, PersistedVendorRef>,
  observedAt: string,
): ContractInsert[] {
  const payloads = new Map<string, ContractInsert>();

  for (const record of records) {
    const primeVendor = requireVendor(record, "prime", vendorsByNormalizedName);
    const sourceHash = createContractSourceHash(record);
    const sourceContractId = getCheckbookField(record, "prime_contract_id") ?? "UNKNOWN";

    payloads.set(sourceHash, {
      source_contract_id: sourceContractId,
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
      fiscal_year: getCheckbookField(record, "year") ?? params.fiscal_year ?? null,
      status: params.status,
      category: params.category,
      includes_subvendors: parseCheckbookBoolean(getCheckbookField(record, "contract_includes_sub_vendors")),
      raw_record: record.raw,
      source_hash: sourceHash,
      last_seen_at: observedAt,
    });
  }

  return Array.from(payloads.values());
}

export function buildSubcontractPayloads(
  records: readonly CheckbookRecord[],
  vendorsByNormalizedName: ReadonlyMap<string, PersistedVendorRef>,
  contractsBySourceHash: ReadonlyMap<string, PersistedContractRef>,
): SubcontractInsert[] {
  const payloads = new Map<string, SubcontractInsert>();

  for (const record of records) {
    const subVendorName = getCheckbookField(record, "sub_vendor");
    if (!isUsableSubVendorName(subVendorName)) {
      continue;
    }

    const primeVendor = requireVendor(record, "prime", vendorsByNormalizedName);
    const subVendor = requireVendor(record, "sub", vendorsByNormalizedName);
    const contractHash = createContractSourceHash(record);
    const contract = contractsBySourceHash.get(contractHash);
    if (!contract) {
      throw new Error(
        `Cannot build subcontract payload for contract "${getCheckbookField(record, "prime_contract_id") ?? "UNKNOWN"}": persisted contract hash ${contractHash} was not returned.`,
      );
    }

    const sourceHash = createSubcontractSourceHash(record);
    payloads.set(sourceHash, {
      contract_id: contract.id,
      prime_vendor_id: primeVendor.id,
      sub_vendor_id: subVendor.id,
      sub_vendor_name: subVendorName ?? subVendor.display_name,
      sub_contract_reference_id: getCheckbookField(record, "sub_contract_reference_id"),
      sub_contract_status: getCheckbookField(record, "sub_contract_status"),
      sub_contract_purpose: getCheckbookField(record, "sub_contract_purpose"),
      sub_contract_industry: getCheckbookField(record, "sub_contract_industry"),
      sub_contract_current_amount: parseCheckbookAmount(getCheckbookField(record, "sub_contract_current_amount")),
      sub_contract_original_amount: parseCheckbookAmount(getCheckbookField(record, "sub_contract_original_amount")),
      sub_vendor_paid_to_date: parseCheckbookAmount(getCheckbookField(record, "sub_vendor_paid_to_date")),
      sub_contract_start_date: parseCheckbookDate(getCheckbookField(record, "sub_contract_start_date")),
      sub_contract_end_date: parseCheckbookDate(getCheckbookField(record, "sub_contract_end_date")),
      sub_contract_registration_date: parseCheckbookDate(
        getCheckbookField(record, "sub_contract_registration_date"),
      ),
      raw_record: record.raw,
      source_hash: sourceHash,
    });
  }

  return Array.from(payloads.values());
}

export function countFullyProcessedRecords(
  records: readonly CheckbookRecord[],
  persistedContractHashes: ReadonlySet<string>,
  persistedSubcontractHashes: ReadonlySet<string>,
) {
  return records.filter((record) => {
    if (!persistedContractHashes.has(createContractSourceHash(record))) {
      return false;
    }

    const subVendorName = getCheckbookField(record, "sub_vendor");
    return (
      !isUsableSubVendorName(subVendorName) ||
      persistedSubcontractHashes.has(createSubcontractSourceHash(record))
    );
  }).length;
}

function addVendorPayload(
  payloads: Map<string, VendorInsert>,
  record: CheckbookRecord,
  kind: "prime" | "sub",
  observedAt: string,
) {
  const identity = getVendorIdentity(record, kind);
  if (!identity) {
    return;
  }

  const mwbeField = kind === "prime" ? "prime_vendor_mwbe_category" : "sub_vendor_mwbe_category";
  const candidate: VendorInsert = {
    normalized_name: identity.normalizedName,
    display_name: identity.displayName,
    mwbe_category: getCheckbookField(record, mwbeField),
    woman_owned_business: kind === "prime" ? getCheckbookField(record, "prime_woman_owned_business") : null,
    emerging_business: kind === "prime" ? getCheckbookField(record, "prime_emerging_business") : null,
    last_seen_at: observedAt,
  };
  const existing = payloads.get(identity.normalizedName);

  payloads.set(identity.normalizedName, existing ? mergeVendorPayload(existing, candidate) : candidate);
}

function mergeVendorPayload(existing: VendorInsert, candidate: VendorInsert): VendorInsert {
  const lastSeenAt = candidate.last_seen_at ?? existing.last_seen_at;
  return {
    ...existing,
    display_name: candidate.display_name,
    mwbe_category: candidate.mwbe_category ?? existing.mwbe_category ?? null,
    woman_owned_business: candidate.woman_owned_business ?? existing.woman_owned_business ?? null,
    emerging_business: candidate.emerging_business ?? existing.emerging_business ?? null,
    ...(lastSeenAt ? { last_seen_at: lastSeenAt } : {}),
  };
}

function requireVendor(
  record: CheckbookRecord,
  kind: "prime" | "sub",
  vendorsByNormalizedName: ReadonlyMap<string, PersistedVendorRef>,
) {
  const identity = getVendorIdentity(record, kind);
  if (!identity) {
    throw new Error(`Cannot build ${kind} vendor relationship: the source vendor name is blank or '-'.`);
  }

  const vendor = vendorsByNormalizedName.get(identity.normalizedName);
  if (!vendor) {
    throw new Error(
      `Cannot build ${kind} vendor relationship for "${identity.displayName}": normalized vendor "${identity.normalizedName}" was not returned by Supabase.`,
    );
  }
  return vendor;
}

function getVendorIdentity(record: CheckbookRecord, kind: "prime" | "sub") {
  const field = kind === "prime" ? "prime_vendor" : "sub_vendor";
  const value = getCheckbookField(record, field);
  if (kind === "sub" && !isUsableSubVendorName(value)) {
    return null;
  }

  const rawName = value ?? "Unknown vendor";
  const normalizedName = normalizeVendorName(rawName);
  if (!normalizedName) {
    if (kind === "sub") {
      return null;
    }
    return { normalizedName: "UNKNOWN VENDOR", displayName: "Unknown vendor" };
  }

  return { normalizedName, displayName: displayVendorName(rawName) };
}
