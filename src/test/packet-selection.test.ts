import { describe, expect, it } from "vitest";
import { selectPacketOpportunities } from "@/lib/data/packet-selection";
import type { Database } from "@/lib/database.types";

type ContractRow = Database["public"]["Tables"]["contracts"]["Row"];
type OpportunityRow = Database["public"]["Tables"]["opportunities"]["Row"];

describe("snapshot packet selection", () => {
  it("prefers current capture windows and removes duplicate contract signals", () => {
    const contracts = new Map<string, ContractRow>([
      ["old", contract("old", "CT-OLD", "Old Vendor")],
      ["soon-a", contract("soon-a", "CT-SOON", "Current Vendor")],
      ["soon-b", contract("soon-b", "CT-SOON", "Current Vendor")],
      ["future", contract("future", "CT-FUTURE", "Future Vendor")],
    ]);

    const selected = selectPacketOpportunities(
      [
        opportunity("old", 100, -1200),
        opportunity("soon-a", 80, 25),
        opportunity("soon-b", 95, 25),
        opportunity("future", 85, 200),
      ],
      contracts,
      10,
    );

    expect(selected.map((item) => item.id)).toEqual(["soon-b", "future", "old"]);
  });
});

function contract(id: string, sourceContractId: string, primeVendorName: string) {
  return { id, source_contract_id: sourceContractId, prime_vendor_name: primeVendorName } as ContractRow;
}

function opportunity(id: string, fitScore: number, daysUntilEnd: number) {
  return { id, contract_id: id, fit_score: fitScore, days_until_end: daysUntilEnd } as OpportunityRow;
}
