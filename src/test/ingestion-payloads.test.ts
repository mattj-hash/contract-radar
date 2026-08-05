import { describe, expect, it } from "vitest";
import type { CheckbookField, CheckbookRecord } from "@/lib/checkbook/client";
import { createContractSourceHash, createSubcontractSourceHash } from "@/lib/checkbook/client";
import {
  buildContractPayloads,
  buildSubcontractPayloads,
  buildVendorPayloads,
  chunkPayloads,
  countFullyProcessedRecords,
  type PersistedContractRef,
  type PersistedVendorRef,
} from "@/lib/agents/ingestion-payloads";

describe("ingestion payloads", () => {
  it("deduplicates vendor and source-hash conflicts before bulk upserts", () => {
    const first = checkbookRecord({
      prime_contract_id: "C-1",
      prime_contract_version: "1",
      prime_vendor: "Acme Foods, Inc.",
      sub_vendor: "-",
      year: "2027",
    });
    const second = checkbookRecord({
      prime_contract_id: "C-2",
      prime_contract_version: "1",
      prime_vendor: "ACME FOODS INCORPORATED",
      sub_vendor: "Meal Partner LLC",
      sub_contract_reference_id: "SUB-1",
      year: "2027",
    });
    const observedAt = "2026-08-04T12:00:00.000Z";
    const vendors = buildVendorPayloads([first, second, second], observedAt);

    expect(vendors.map((vendor) => vendor.normalized_name).toSorted()).toEqual([
      "ACME FOODS INC",
      "MEAL PARTNER LLC",
    ]);

    const vendorRefs = new Map<string, PersistedVendorRef>(
      vendors.map((vendor, index) => [
        vendor.normalized_name,
        {
          id: `vendor-${index}`,
          normalized_name: vendor.normalized_name,
          display_name: vendor.display_name,
        },
      ]),
    );
    const contracts = buildContractPayloads(
      [first, second, second],
      { status: "registered", category: "expense" },
      vendorRefs,
      observedAt,
    );

    expect(contracts).toHaveLength(2);
    expect(new Set(contracts.map((contract) => contract.source_hash)).size).toBe(2);

    const contractRefs = new Map<string, PersistedContractRef>(
      contracts.map((contract, index) => [
        contract.source_hash,
        {
          id: `contract-${index}`,
          source_hash: contract.source_hash,
          prime_vendor_id: contract.prime_vendor_id ?? null,
        },
      ]),
    );
    const subcontracts = buildSubcontractPayloads([first, second, second], vendorRefs, contractRefs);

    expect(subcontracts).toHaveLength(1);
    expect(subcontracts[0]?.sub_vendor_name).toBe("Meal Partner LLC");
    expect(subcontracts[0]?.source_hash).toBe(createSubcontractSourceHash(second));
  });

  it("counts only source rows whose contract and applicable subcontract completed", () => {
    const noSubvendor = checkbookRecord({ prime_contract_id: "C-1", prime_vendor: "Prime One", sub_vendor: "-" });
    const withSubvendor = checkbookRecord({
      prime_contract_id: "C-2",
      prime_vendor: "Prime Two",
      sub_vendor: "Food Sub",
      sub_contract_reference_id: "SUB-2",
    });
    const contracts = new Set([
      createContractSourceHash(noSubvendor),
      createContractSourceHash(withSubvendor),
    ]);

    expect(countFullyProcessedRecords([noSubvendor, withSubvendor], contracts, new Set())).toBe(1);
    expect(
      countFullyProcessedRecords(
        [noSubvendor, withSubvendor],
        contracts,
        new Set([createSubcontractSourceHash(withSubvendor)]),
      ),
    ).toBe(2);
  });

  it("creates bounded chunks and rejects invalid chunk sizes", () => {
    expect(chunkPayloads(Array.from({ length: 450 }, (_, index) => index)).map((chunk) => chunk.length)).toEqual([
      200,
      200,
      50,
    ]);
    expect(() => chunkPayloads([1], 0)).toThrow("positive integer");
  });
});

function checkbookRecord(fields: Partial<Record<CheckbookField, string>>): CheckbookRecord {
  const raw: Record<string, string | null> = {};
  for (const [field, value] of Object.entries(fields)) {
    raw[field] = value ?? null;
  }
  return { ...fields, raw };
}
